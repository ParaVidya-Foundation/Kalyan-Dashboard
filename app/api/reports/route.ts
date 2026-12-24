import { parseJson } from "@/lib/api-helpers"
import { answer, keepPdfReport, keepSchema, listPdfReports } from "@/lib/server/pdf-reports"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** GET: the PDF reports that the signed-in person made. */
export const GET = (request: Request) => answer(request, async () => ({ reports: await listPdfReports() }))

/** POST {kinds, input, options?, partner?, pages}: notes that a report was made. The PDF stays in the browser. */
export const POST = (request: Request) =>
  answer(request, async () => {
    const body = await parseJson(request, keepSchema)
    return "response" in body ? body.response : { report: await keepPdfReport(body.data) }
  })
