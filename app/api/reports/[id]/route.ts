import { answer, deletePdfReport } from "@/lib/server/pdf-reports"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** Takes one report out of its owner's history. */
export const DELETE = (request: Request, { params }: { params: Promise<{ id: string }> }) =>
  answer(request, async () => {
    await deletePdfReport((await params).id)
    return { ok: true }
  })
