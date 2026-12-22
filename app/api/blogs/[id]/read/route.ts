import { tooMany } from "@/lib/server/rate-limit"
import { asServer, visitorKey } from "@/lib/server/research/db"
import { answer, idOf, PRIVATE, sameSite } from "@/lib/server/research/http"
import { createSupabaseServerClient } from "@/lib/server/supabase"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const BOT = /bot|crawl|spider|slurp|preview|headless|curl|wget|python|node|monitor/i

/** POST: the page sends this once somebody has stayed and scrolled (components/blogs/reading.tsx). Counted once per reader and day. */
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(async () => {
    sameSite(request)
    const limited = tooMany(request, "reading")
    if (limited) return limited
    const id = idOf((await params).id)
    if (!BOT.test(request.headers.get("user-agent") ?? "bot")) {
      const { data } = await (await createSupabaseServerClient()).auth.getClaims()
      const user = data?.claims?.sub ?? null
      const reader = visitorKey(request, `blog:${new Date().toISOString().slice(0, 10)}`, user)
      if (reader) await asServer("blog_read_add", { p_blog: id, p_reader: reader, p_user: user })
    }
    return new Response(null, { status: 204, headers: PRIVATE })
  })
