import { createClient } from "@supabase/supabase-js"
import { getSupabaseEnv } from "@/lib/server/env"
import { tooMany } from "@/lib/server/rate-limit"
import { createSupabaseServerClient } from "@/lib/server/supabase"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/** What the database announces (supabase/migrations/20261221100000_connect_follow_only.sql). */
const EVENTS = new Set(["bell", "network"])
const OPEN_FOR = 50_000

/**
 * GET: live updates for the signed-in person, as server-sent events. The server listens to their own
 * private Realtime channel with their own token, so Realtime's policy lets them hear nothing else.
 * Only the event's name is passed on ("bell", "network"); the page then asks for the new data the
 * usual way. The stream ends after 50 seconds and the browser opens it again. 204 tells the browser
 * not to: live updates aren't available, and the page keeps asking now and then instead.
 */
export async function GET(request: Request) {
  const limited = tooMany(request, "search")
  if (limited) return limited
  let env: ReturnType<typeof getSupabaseEnv>
  try {
    env = getSupabaseEnv()
  } catch {
    return new Response(null, { status: 204 })
  }
  const supabase = await createSupabaseServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response(null, { status: 204 })
  // The cookie's token, after getUser() checked it with the auth server.
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return new Response(null, { status: 204 })

  const client = createClient(env.url, env.publishableKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  await client.realtime.setAuth(session.access_token)
  const channel = client.channel(`user:${user.id}`, { config: { private: true } })
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false
      const send = (text: string) => {
        if (!closed) controller.enqueue(encoder.encode(text))
      }
      const close = () => {
        if (closed) return
        closed = true
        clearInterval(ping)
        clearTimeout(end)
        void client.removeAllChannels()
        try {
          controller.close()
        } catch {}
      }
      // Reconnect after 3 s when the stream ends; comments keep proxies from closing it early.
      send("retry: 3000\n\n")
      const ping = setInterval(() => send(": ping\n\n"), 20_000)
      const end = setTimeout(close, OPEN_FOR)
      request.signal.addEventListener("abort", close)
      channel
        .on("broadcast", { event: "*" }, ({ event }) => {
          if (EVENTS.has(event)) send(`event: ${event}\ndata: 1\n\n`)
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") send("event: ready\ndata: 1\n\n")
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            // Realtime refused or isn't set up: the page falls back to asking now and then.
            send("event: off\ndata: 1\n\n")
            close()
          }
        })
    },
    cancel() {
      void client.removeAllChannels()
    },
  })
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } })
}
