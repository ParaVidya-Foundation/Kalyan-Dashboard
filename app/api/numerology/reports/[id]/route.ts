import { parseJson } from "@/lib/api-helpers"
import { deleteReport, getReport, shareReport, shareSchema } from "@/lib/server/numerology"
import { answer } from "@/lib/server/numerology-route"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ id: string }> }

/** One saved report, only for its owner. PATCH {share, withDate} makes or removes its link. */
export const GET = (request: Request, { params }: Context) => answer(request, async () => getReport((await params).id))
export const DELETE = (request: Request, { params }: Context) =>
  answer(request, async () => {
    await deleteReport((await params).id)
    return { ok: true }
  })
export const PATCH = (request: Request, { params }: Context) =>
  answer(request, async () => {
    const body = await parseJson(request, shareSchema)
    return "response" in body ? body.response : { saved: await shareReport((await params).id, body.data) }
  })
