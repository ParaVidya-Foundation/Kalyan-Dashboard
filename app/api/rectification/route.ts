import { parseJson } from "@/lib/api-helpers"
import { rectificationSchema } from "@/lib/astro/rectification/schema"
import { answer, calculate } from "@/lib/server/rectification"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 60

/** POST: searches the uncertain birth time. Signed-in people only; nothing is stored. */
export const POST = (request: Request) =>
  answer(request, true, async () => {
    const body = await parseJson(request, rectificationSchema)
    return "response" in body ? body.response : calculate(body.data)
  })
