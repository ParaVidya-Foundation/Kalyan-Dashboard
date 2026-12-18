import { after } from "next/server"
import { tooMany } from "@/lib/server/rate-limit"
import { asServer, visitorKey } from "@/lib/server/research/db"
import { pagePicture, readPage } from "@/lib/server/research/files"
import { answer, idOf, missing, ok, PRIVATE } from "@/lib/server/research/http"
import { createSupabaseServerClient } from "@/lib/server/supabase"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const BOT = /bot|crawl|spider|slurp|preview|headless|curl|wget|python|node|monitor/i

/**
 * GET one page: its text as JSON, or its picture with ?image=1. ?no= picks an earlier published
 * version, ?version= an unpublished file. The database decides for every request whether this
 * person may have this page; from page 3 that takes an account.
 */
export function GET(request: Request, { params }: { params: Promise<{ id: string; page: string }> }) {
  return answer(async () => {
    const limited = tooMany(request, "reading")
    if (limited) return limited
    const { id, page } = await params
    const query = new URL(request.url).searchParams
    const [paper, number] = [idOf(id), /^\d{1,4}$/.test(page) ? Number(page) : 0]
    const no = /^\d{1,4}$/.test(query.get("no") ?? "") ? Number(query.get("no")) : null
    const result = await readPage(paper, number, query.has("version") ? idOf(query.get("version")) : null, no)
    if (!result.allow) {
      if (result.reason === "missing") throw missing()
      return ok({ needs: result.reason }, result.reason === "sign-in" ? 401 : 403)
    }
    if (query.has("image")) {
      return new Response(await pagePicture(result), { headers: { ...PRIVATE, "Content-Type": "image/webp", "Content-Disposition": "inline", "X-Robots-Tag": "noindex" } })
    }
    if (number === 1 && !query.has("version") && !BOT.test(request.headers.get("user-agent") ?? "bot")) {
      const { data } = await (await createSupabaseServerClient()).auth.getClaims()
      const user = data?.claims?.sub ?? null
      const reader = visitorKey(request, new Date().toISOString().slice(0, 10), user)
      if (reader) after(() => asServer("research_read_add", { p_paper: paper, p_reader: reader, p_user: user }).catch(() => {}))
    }
    return ok({ page: result.page, text: result.text, width: result.width, height: result.height })
  })
}
