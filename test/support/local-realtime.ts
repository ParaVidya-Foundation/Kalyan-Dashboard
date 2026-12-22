/**
 * The part of Supabase Realtime this app uses, for the local stand-in: private broadcast channels that
 * the database writes to with realtime.send(). Whether somebody may listen is decided as on the hosted
 * service: by the policies on realtime.messages, asked as that person.
 */
import { createHash } from "node:crypto"
import type { IncomingMessage, Server } from "node:http"
import type { Duplex } from "node:stream"
import type { PGlite } from "@electric-sql/pglite"

export const REALTIME_PLATFORM = `
create schema realtime;
grant usage on schema realtime to anon, authenticated, service_role;
create table realtime.messages (id uuid primary key default gen_random_uuid(), topic text not null, extension text not null, payload jsonb, event text, private boolean default false, inserted_at timestamptz not null default now());
alter table realtime.messages enable row level security;
grant select, insert on realtime.messages to authenticated;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
create function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$
  select pg_notify('kalyan_realtime', json_build_object('payload', payload, 'event', event, 'topic', topic)::text);
$$;
`
type Channel = { topic: string; join: string | null }
const quote = (s: string) => `'${s.replaceAll("'", "''")}'`

function frame(text: string, op = 1): Buffer {
  const data = Buffer.from(text)
  const head = data.length < 126 ? Buffer.from([0x80 | op, data.length]) : Buffer.from([0x80 | op, 126, data.length >> 8, data.length & 255])
  return Buffer.concat([head, data])
}
/** Whole, masked frames from the browser side of the protocol; anything unfinished stays in the buffer. */
function* frames(state: { buffer: Buffer }) {
  for (;;) {
    const b = state.buffer
    if (b.length < 2) return
    let size = b[1] & 127, at = 2
    if (size === 126) { if (b.length < 4) return; size = b.readUInt16BE(2); at = 4 }
    else if (size === 127) { if (b.length < 10) return; size = Number(b.readBigUInt64BE(2)); at = 10 }
    if (b.length < at + 4 + size) return
    const mask = b.subarray(at, at + 4), data = Buffer.from(b.subarray(at + 4, at + 4 + size)).map((x, i) => x ^ mask[i & 3])
    state.buffer = b.subarray(at + 4 + size)
    yield { op: b[0] & 15, text: Buffer.from(data).toString() }
  }
}

export async function serveRealtime(server: Server, pg: PGlite, personOf: (token: string) => string | null) {
  const open = new Map<Duplex, Map<string, Channel>>()
  const send = (socket: Duplex, message: unknown[]) => void (socket.writable && socket.write(frame(JSON.stringify(message))))

  const mayListen = (user: string, topic: string) =>
    pg.transaction(async (tx) => {
      const { rows } = await tx.query<{ id: string }>(`insert into realtime.messages (topic, extension) values (${quote(topic)}, 'broadcast') returning id`)
      await tx.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', ${quote(user)}, true), set_config('realtime.topic', ${quote(topic)}, true);`)
      const seen = await tx.query(`select 1 from realtime.messages where id = '${rows[0].id}'`)
      await tx.rollback()
      return seen.rows.length > 0
    })

  const stop = await pg.listen("kalyan_realtime", (text) => {
    const { topic, event, payload } = JSON.parse(text) as { topic: string; event: string; payload: unknown }
    for (const [socket, channels] of open) {
      const c = channels.get(`realtime:${topic}`)
      if (c) send(socket, [c.join, null, c.topic, "broadcast", { type: "broadcast", event, payload }])
    }
  })

  server.on("upgrade", (request: IncomingMessage, socket: Duplex) => {
    if (!request.url?.startsWith("/realtime/v1/websocket")) return void socket.destroy()
    const accept = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64")
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    const channels = new Map<string, Channel>()
    const state = { buffer: Buffer.alloc(0) as Buffer }
    open.set(socket, channels)
    const end = () => (open.delete(socket), socket.destroy())
    socket.on("error", end).on("close", end).on("data", async (chunk: Buffer) => {
      state.buffer = Buffer.concat([state.buffer, chunk])
      for (const { op, text } of frames(state)) {
        if (op === 8) return void end()
        if (op !== 1) continue
        const [join, ref, topic, event, payload] = JSON.parse(text) as [string | null, string | null, string, string, { access_token?: string; config?: { private?: boolean } }]
        const reply = (status: "ok" | "error", response: object = {}) => send(socket, [join, ref, topic, "phx_reply", { status, response }])
        if (event === "phx_join") {
          const user = personOf(payload.access_token ?? "")
          const allowed = !!payload.config?.private && !!user && (await mayListen(user, topic.replace(/^realtime:/, "")).catch(() => false))
          if (allowed) channels.set(topic, { topic, join })
          reply(allowed ? "ok" : "error", allowed ? { postgres_changes: [] } : { reason: "Unauthorized: You do not have permissions to read from this Channel topic" })
        } else if (event === "phx_leave") {
          channels.delete(topic)
          reply("ok")
        } else if (event === "heartbeat") reply("ok")
      }
    })
  })
  return async () => {
    for (const socket of open.keys()) socket.destroy()
    await stop()
  }
}
