import { parseJson } from "@/lib/api-helpers"
import { reportSchema } from "@/lib/research/types"
import { tooMany } from "@/lib/server/rate-limit"
import { asServer, asUser, getMe, ResearchError, visitorKey } from "@/lib/server/research/db"
import { answer, ok, sameSite } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST a report. Copyright, privacy and impersonation can be reported without an account. */
export function POST(request: Request) {
  return answer(async () => {
    sameSite(request)
    const limited = tooMany(request, "files")
    if (limited) return limited
    const body = await parseJson(request, reportSchema)
    if ("response" in body) return body.response
    if (await getMe()) await asUser("research_report", { p: body.data })
    else if (["copyright", "privacy", "impersonation"].includes(body.data.reason)) await asServer("research_report_guest", { p: body.data, p_key: visitorKey(request, "report") ?? "unknown" })
    else throw new ResearchError("Please sign in first.", 401, "sign-in")
    return ok({ ok: true }, 201)
  })
}
