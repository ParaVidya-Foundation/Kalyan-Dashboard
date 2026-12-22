import { parseJson } from "@/lib/api-helpers"
import { listReports, saveReport, saveSchema } from "@/lib/server/numerology"
import { answer } from "@/lib/server/numerology-route"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET: the signed-in person's own saved reports. */
export const GET = (request: Request) => answer(request, async () => ({ reports: await listReports() }))

/** POST {date, method, label}: calculates the report here and keeps it in the signed-in person's account. */
export const POST = (request: Request) =>
  answer(request, async () => {
    const body = await parseJson(request, saveSchema)
    return "response" in body ? body.response : { saved: await saveReport(body.data) }
  })
