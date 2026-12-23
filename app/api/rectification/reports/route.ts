import { parseJson } from "@/lib/api-helpers"
import { answer, listReports, saveReport, saveSchema } from "@/lib/server/rectification"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/** GET: the signed-in person's own saved reports. */
export const GET = (request: Request) => answer(request, false, async () => ({ reports: await listReports() }))

/** POST {request, label, consent}: calculates the report here and keeps it in the signed-in person's account. */
export const POST = (request: Request) =>
  answer(request, true, async () => {
    const body = await parseJson(request, saveSchema)
    return "response" in body ? body.response : { saved: await saveReport(body.data) }
  })
