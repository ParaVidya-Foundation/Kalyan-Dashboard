import { readLimited } from "@/lib/api-helpers"
import { cleanDoc } from "@/lib/blogs/doc"
import { saveSchema, type State } from "@/lib/blogs/types"
import { asUser, ResearchError } from "@/lib/server/research/db"
import { answer, ok, sameSite } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST: save the text of an article, by hand or automatically. 412 means it was changed somewhere else in the meantime. */
export const POST = (request: Request) =>
  answer(async () => {
    sameSite(request)
    const bytes = await readLimited(request, 1_500_000)
    if (!bytes) throw new ResearchError("This article is too long. Please split it into parts.", 413)
    let body: unknown
    try {
      body = JSON.parse(new TextDecoder().decode(bytes))
    } catch {
      throw new ResearchError("Please check the form.", 400)
    }
    const parsed = saveSchema.safeParse(body)
    if (!parsed.success) throw new ResearchError(parsed.error.issues[0]?.message ?? "Please check the form.", 400)
    const { id, version, key, manual, summary, keep, article } = parsed.data
    return ok(await asUser<State>("blog_save", { p_id: id, p_version: version, p: { ...article, content: cleanDoc(article.content) }, p_key: key, p_manual: manual, p_summary: summary, p_keep: keep }))
  })
