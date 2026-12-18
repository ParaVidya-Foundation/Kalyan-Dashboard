import { tooMany } from "@/lib/server/rate-limit"
import { asUser, ResearchError } from "@/lib/server/research/db"
import { readFile } from "@/lib/server/research/files"
import { answer, idOf, missing, PRIVATE } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Answer = { path: string; filename: string; mime: string } | { reason: "sign-in" | "missing" | "licence" }

/** GET the original PDF, or ?supplement=<id>. For signed-in readers, as the licence allows. The file passes through here: no storage link exists. */
export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return answer(async () => {
    const limited = tooMany(request, "files")
    if (limited) return limited
    const supplement = new URL(request.url).searchParams.get("supplement")
    const file = await asUser<Answer>("research_file", { p_paper: idOf((await params).id), p_supplement: supplement === null ? null : idOf(supplement) })
    if ("reason" in file) {
      if (file.reason === "missing") throw missing()
      throw file.reason === "sign-in" ? new ResearchError("Please sign in first.", 401, "sign-in") : new ResearchError("This paper can be read here, but not downloaded.", 403)
    }
    const body = await readFile(file.path)
    // Always a download, never shown by the browser on this site's address.
    return new Response(body.stream(), { headers: { ...PRIVATE, "Content-Type": file.mime, "Content-Length": String(body.size), "Content-Disposition": `attachment; filename="${file.filename}"`, "Content-Security-Policy": "sandbox; default-src 'none'" } })
  })
}
