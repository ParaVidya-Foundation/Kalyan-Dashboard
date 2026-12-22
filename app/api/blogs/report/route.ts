import { parseJson } from "@/lib/api-helpers"
import { reportSchema } from "@/lib/blogs/types"
import { tooMany } from "@/lib/server/rate-limit"
import { asServer, ResearchError, visitorKey } from "@/lib/server/research/db"
import { answer, ok, sameSite } from "@/lib/server/research/http"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST a report about an article. Copyright, privacy and impersonation can be reported without an account. */
export const POST = (request: Request) =>
  answer(async () => {
    sameSite(request)
    const limited = tooMany(request, "files")
    if (limited) return limited
    const body = await parseJson(request, reportSchema)
    if ("response" in body) return body.response
    const { targetId, reason, details, contactEmail } = body.data
    const user = await getSessionUser().catch(() => null)
    const reporter = user?.status === "active" ? user.id : null
    if (!reporter) {
      if (!["copyright", "privacy", "impersonation"].includes(reason)) throw new ResearchError("Please sign in first.", 401, "sign-in")
      if (!(await asServer<boolean>("research_take", { p_key: `blog-report:${visitorKey(request, "report") ?? "unknown"}`, p_max: 5, p_seconds: 86_400 }))) throw new ResearchError("You have done this many times in a short while. Please try again later.", 429)
    }
    await asServer("blog_report_add", { p_blog: targetId, p_reason: reason, p_description: details, p_contact: contactEmail ?? null, p_reporter: reporter })
    return ok({ ok: true }, 201)
  })
