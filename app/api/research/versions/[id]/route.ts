import { z } from "zod"
import { parseJson, readLimited } from "@/lib/api-helpers"
import { ResearchError } from "@/lib/server/research/db"
import { finishUpload, PART_BYTES, processPages, putPart } from "@/lib/server/research/files"
import { answer, idOf, ok, sameSite } from "@/lib/server/research/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60
type Context = { params: Promise<{ id: string }> }

/** PUT ?part=0: one part of the PDF. */
export function PUT(request: Request, { params }: Context) {
  return answer(async () => {
    sameSite(request)
    const bytes = await readLimited(request, PART_BYTES)
    if (!bytes?.length) throw new ResearchError("This part of the file is too large or empty.", 413)
    await putPart(idOf((await params).id), Number(new URL(request.url).searchParams.get("part") ?? NaN), bytes)
    return ok({ ok: true })
  })
}

const step = z.discriminatedUnion("action", [z.object({ action: z.literal("finish"), parts: z.number().int().min(1).max(50) }), z.object({ action: z.literal("process") })])

/** POST finish: check and store the file. POST process: draw more pages; repeat until `status` is ready or failed. */
export function POST(request: Request, { params }: Context) {
  return answer(async () => {
    sameSite(request)
    const body = await parseJson(request, step)
    if ("response" in body) return body.response
    const id = idOf((await params).id)
    return ok(body.data.action === "finish" ? await finishUpload(id, body.data.parts) : await processPages(id))
  })
}
