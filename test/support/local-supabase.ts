/**
 * A small local stand-in for a Supabase project, for tests and local staging. It runs real Postgres with
 * pgvector in this process (PGlite), applies every file in supabase/migrations, and serves the
 * parts of the Data API, Auth and Storage that this app uses. Roles, grants, Row-Level Security
 * and functions are therefore the real ones; only the HTTP layer is imitated.
 *
 * Not a replacement for `pnpm test:db`, which checks the hosted project.
 */
import { generateKeyPairSync, randomUUID, sign } from "node:crypto"
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import path from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { vector } from "@electric-sql/pglite-pgvector"

export const PUBLISHABLE_KEY = "sb_publishable_local_test_only"
export const SECRET_KEY = "sb_secret_local_test_only_000"

const PLATFORM = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema extensions; create schema auth; create schema storage;
grant usage on schema extensions, public, auth, storage to anon, authenticated, service_role;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, password text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
`
// The hosted project's grants for the secret key on the Phase 1 tables (later tables get none).
const HOSTED_GRANTS = `grant all on public.profiles, public.user_roles, public.role_permissions, public.audit_logs, public.usage_daily to service_role;
grant usage on all sequences in schema public to service_role;`

export type LocalSupabase = Awaited<ReturnType<typeof startLocalSupabase>>

export async function startLocalSupabase({ port = 0, dataDir }: { port?: number; dataDir?: string } = {}) {
  if (dataDir) mkdirSync(dataDir, { recursive: true })
  const pg = await PGlite.create({ dataDir: dataDir && path.join(dataDir, "db"), extensions: { vector } })
  const fresh = !(await pg.query("select 1 from pg_roles where rolname = 'service_role'")).rows.length
  if (fresh) {
    await pg.exec(PLATFORM)
    const dir = path.resolve(__dirname, "../../supabase/migrations")
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await pg.exec(readFileSync(path.join(dir, file), "utf8"))
      if (file.includes("phase1")) await pg.exec(HOSTED_GRANTS)
    }
  }

  const files = dataDir ? new StoredFiles(path.join(dataDir, "files")) : new Map<string, Buffer>()
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" })
  const jwk = { ...publicKey.export({ format: "jwk" }), kid: "local", alg: "ES256", use: "sig" }
  let url = ""

  const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url")
  function token(user: { id: string; email: string }) {
    const now = Math.floor(Date.now() / 1000)
    const body = `${b64({ alg: "ES256", kid: "local", typ: "JWT" })}.${b64({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iss: `${url}/auth/v1`, iat: now, exp: now + 3600, session_id: randomUUID() })}`
    return `${body}.${sign("sha256", Buffer.from(body), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url")}`
  }
  const session = (user: { id: string; email: string }) => ({
    access_token: token(user), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: randomUUID(),
    user: { id: user.id, email: user.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString(), email_confirmed_at: new Date().toISOString() },
  })

  /** Run one statement as the role and user a request stands for, like PostgREST does. */
  async function run(request: IncomingMessage, sql: string) {
    const bearer = request.headers.authorization?.replace("Bearer ", "") ?? ""
    const secret = request.headers.apikey === SECRET_KEY && !bearer.startsWith("eyJ")
    const claims = bearer.startsWith("eyJ") ? (JSON.parse(Buffer.from(bearer.split(".")[1], "base64url").toString()) as { sub: string }) : null
    return pg.transaction(async (tx) => {
      await tx.exec(`set local role ${secret ? "service_role" : claims ? "authenticated" : "anon"}; select set_config('request.jwt.claim.sub', ${literal(claims?.sub ?? "")}, true);`)
      return (await tx.query<Record<string, unknown>>(sql)).rows
    })
  }

  async function rest(request: IncomingMessage, target: URL, body: unknown) {
    const name = target.pathname.replace("/rest/v1/", "")
    if (name.startsWith("rpc/")) {
      const fn = ident(name.slice(4))
      const args = Object.entries((body ?? {}) as object).map(([k, v]) => `${ident(k)} => ${literal(v)}`)
      const kind = await pg.query<{ retset: boolean; void: boolean }>(`select proretset as retset, prorettype = 'void'::regtype as void from pg_proc where proname = ${literal(name.slice(4))}`)
      const rows = await run(request, `select ${kind.rows[0]?.retset ? "*" : "to_jsonb(f) as value"} from public.${fn}(${args.join(", ")}) as f`)
      return kind.rows[0]?.retset ? rows : kind.rows[0]?.void ? undefined : (rows[0]?.value ?? null)
    }

    const table = `public.${ident(name)}`
    const columns = (target.searchParams.get("select") ?? "*").split(",").map((c) => (c === "*" ? c : ident(c))).join(", ")
    const filters: string[] = []
    for (const [key, value] of target.searchParams) {
      if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(key)) continue
      const [, not, op, operand] = /^(not\.)?(\w+)\.([\s\S]*)$/.exec(value)!
      const symbol = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" }[op]
      const list = () => operand.slice(1, -1).split(",").map((v) => literal(v.replace(/^"|"$/g, ""))).join(", ")
      const test = op === "in" ? `${ident(key)} in (${list()})` : op === "is" ? `${ident(key)} is ${operand === "null" ? "null" : "not null"}` : `${ident(key)} ${symbol} ${literal(operand)}`
      filters.push(not ? `not (${test})` : test)
    }
    const where = filters.length ? ` where ${filters.join(" and ")}` : ""
    const returning = /return=representation/.test(String(request.headers.prefer)) ? ` returning ${columns}` : ""
    const order = target.searchParams.get("order")?.split(",").map((o) => `${ident(o.split(".")[0])} ${o.includes(".desc") ? "desc" : "asc"}`).join(", ")

    let sql = ""
    if (request.method === "GET") {
      const [limit, offset] = [target.searchParams.get("limit"), target.searchParams.get("offset")]
      // Supabase caps every response at 1000 rows.
      sql = `select ${columns} from ${table}${where}${order ? ` order by ${order}` : ""} limit ${Math.min(Number(limit ?? 1000), 1000)} offset ${Number(offset ?? 0)}`
    } else if (request.method === "DELETE") sql = `delete from ${table}${where}${returning}`
    else {
      const rows = (Array.isArray(body) ? body : [body]) as Record<string, unknown>[]
      const keys = Object.keys(rows[0]).map(ident)
      const source = `json_populate_recordset(null::${table}, ${literal(rows)}::json)`
      if (request.method === "PATCH") sql = `update ${table} set ${keys.map((k) => `${k} = (select ${k} from ${source})`).join(", ")}${where}${returning}`
      else {
        const merge = /merge-duplicates/.test(String(request.headers.prefer))
        const key = merge && (await pg.query<{ c: string }>(`select a.attname as c from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey) where i.indisprimary and i.indrelid = ${literal(table)}::regclass`)).rows.map((r) => ident(r.c))
        sql = `insert into ${table} (${keys.join(", ")}) select ${keys.join(", ")} from ${source}${key ? ` on conflict (${key.join(", ")}) do update set ${keys.map((k) => `${k} = excluded.${k}`).join(", ")}` : ""}${returning}`
      }
    }
    return run(request, sql)
  }

  async function auth(request: IncomingMessage, target: URL, body: unknown): Promise<[number, unknown]> {
    const route = target.pathname.replace("/auth/v1/", "")
    const input = (body ?? {}) as { email: string; password: string }
    if (route === ".well-known/jwks.json") return [200, { keys: [jwk] }]
    if (route === "token" && target.searchParams.get("grant_type") === "password") {
      const { rows } = await pg.query<{ id: string; email: string }>(`select id, email from auth.users where email = ${literal(input.email)} and password = ${literal(input.password)}`)
      return rows[0] ? [200, session(rows[0])] : [400, { error_code: "invalid_credentials", msg: "Invalid login credentials" }]
    }
    if (route === "logout") return [204, undefined]
    return [404, { msg: `Not imitated: ${route}` }]
  }

  function storage(request: IncomingMessage, response: ServerResponse, target: URL, raw: Buffer): void {
    const send = (status: number, value: unknown) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(value))
    const route = decodeURIComponent(target.pathname.replace("/storage/v1/object/", ""))
    const signed = route.startsWith("upload/sign/")
    const name = signed ? route.slice("upload/sign/".length) : route
    if (signed && request.method === "PUT") {
      if (target.searchParams.get("token") !== `one-time-${name}`) return void send(400, { message: "Invalid signature" })
      files.set(name, upload(request, raw))
      return void send(200, { Key: name })
    }
    if (request.headers.apikey !== SECRET_KEY) return void send(403, { statusCode: "403", message: "new row violates row-level security policy" })
    if (signed) return void send(200, { url: `/object/upload/sign/${name}?token=one-time-${name}` })
    if (request.method === "DELETE") {
      for (const prefix of (JSON.parse(raw.toString()) as { prefixes: string[] }).prefixes) files.delete(`${name}/${prefix}`)
      return void send(200, [])
    }
    if (request.method === "POST") {
      files.set(name, upload(request, raw))
      return void send(200, { Key: name, Id: randomUUID() })
    }
    const info = name.startsWith("info/")
    const file = files.get(info ? name.slice("info/".length) : name)
    if (!file) return void send(404, { statusCode: "404", message: "Object not found" })
    if (info) return void send(200, { name, size: file.length })
    response.writeHead(200, { "content-type": "application/octet-stream", "content-length": file.length }).end(request.method === "HEAD" ? undefined : file)
  }

  const server = createServer(async (request, response) => {
    const target = new URL(request.url ?? "/", "http://local")
    const parts: Buffer[] = []
    for await (const part of request) parts.push(part as Buffer)
    const raw = Buffer.concat(parts)
    try {
      if (target.pathname.startsWith("/storage/v1/")) return storage(request, response, target, raw)
      const body: unknown = raw.length ? JSON.parse(raw.toString()) : undefined
      if (target.pathname.startsWith("/auth/v1/")) {
        const [status, value] = await auth(request, target, body)
        return void response.writeHead(status, { "content-type": "application/json" }).end(value === undefined ? undefined : JSON.stringify(value))
      }
      let value = await rest(request, target, body)
      if (/vnd\.pgrst\.object/.test(String(request.headers.accept))) {
        const rows = value as unknown[]
        if (rows.length !== 1) return void response.writeHead(406, { "content-type": "application/json" }).end(JSON.stringify({ code: "PGRST116", message: "Cannot coerce the result to a single JSON object", details: `The result contains ${rows.length} rows` }))
        value = rows[0]
      }
      const text = value === undefined ? "" : JSON.stringify(value)
      response.writeHead(text ? 200 : 204, { "content-type": "application/json" }).end(text)
    } catch (error) {
      const { code = "XX000", message } = error as { code?: string; message: string }
      response.writeHead(code === "42501" ? 403 : code === "23505" ? 409 : 400, { "content-type": "application/json" }).end(JSON.stringify({ code, message, details: null, hint: null }))
    }
  })
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve))
  url = `http://127.0.0.1:${(server.address() as { port: number }).port}`

  return {
    url,
    pg,
    files,
    env: { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: SECRET_KEY },
    /** A user with a signed token, as if they had just signed in. */
    async createUser(email: string, { password = randomUUID(), role }: { password?: string; role?: "admin" | "super_admin" } = {}) {
      const { rows } = await pg.query<{ id: string }>(`insert into auth.users (email, password, raw_user_meta_data) values (${literal(email)}, ${literal(password)}, '{"full_name":"Test Reader"}') returning id`)
      if (role) await pg.query(`insert into public.user_roles (user_id, role) values ('${rows[0].id}', '${role}')`)
      return { id: rows[0].id, email, password, token: token({ id: rows[0].id, email }) }
    },
    async close() {
      server.closeAllConnections()
      await new Promise((resolve) => server.close(resolve))
      await pg.close()
    },
  }
}

/** Uploaded files that survive a restart. Names become one flat, safe file name. */
class StoredFiles extends Map<string, Buffer> {
  private readonly dir: string
  constructor(dir: string) {
    super()
    this.dir = dir
    mkdirSync(dir, { recursive: true })
    for (const file of readdirSync(dir)) super.set(decodeURIComponent(file), readFileSync(path.join(dir, file)))
  }
  set(name: string, data: Buffer) {
    writeFileSync(path.join(this.dir, encodeURIComponent(name)), data)
    return super.set(name, data)
  }
  delete(name: string) {
    rmSync(path.join(this.dir, encodeURIComponent(name)), { force: true })
    return super.delete(name)
  }
}

const ident = (name: string) => `"${name.trim().replace(/"/g, '""')}"`
function literal(value: unknown): string {
  if (value === null || value === undefined) return "null"
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  return `'${(typeof value === "string" ? value : JSON.stringify(value)).replace(/'/g, "''")}'`
}

/** The file in an upload: supabase-js sends Blobs as multipart and Buffers as the raw body. */
function upload(request: IncomingMessage, raw: Buffer): Buffer {
  const boundary = /boundary=(.+)$/.exec(String(request.headers["content-type"]))?.[1]
  if (!boundary) return raw
  const part = raw.lastIndexOf("\r\n\r\n", raw.lastIndexOf(`\r\n--${boundary}--`)) + 4
  return raw.subarray(part, raw.lastIndexOf(`\r\n--${boundary}--`))
}
