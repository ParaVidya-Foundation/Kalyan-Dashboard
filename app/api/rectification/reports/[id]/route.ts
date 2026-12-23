import { parseJson } from "@/lib/api-helpers"
import { confirmSchema } from "@/lib/astro/rectification/schema"
import { answer, confirmTime, deleteReport, getReport } from "@/lib/server/rectification"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ id: string }> }

/** One saved report, only for its owner. PATCH {confirm: {date, time} | null} keeps or removes the chosen time. */
export const GET = (request: Request, { params }: Context) => answer(request, false, async () => getReport((await params).id))
export const DELETE = (request: Request, { params }: Context) =>
  answer(request, false, async () => {
    await deleteReport((await params).id)
    return { ok: true }
  })
export const PATCH = (request: Request, { params }: Context) =>
  answer(request, false, async () => {
    const body = await parseJson(request, confirmSchema)
    return "response" in body ? body.response : { saved: await confirmTime((await params).id, body.data.confirm) }
  })
