import { NextResponse } from "next/server"
import { z } from "zod"
import { jsonError, parseJson } from "@/lib/api-helpers"
import { fromThisSite } from "@/lib/server/origin"
import { keepAnswer } from "@/lib/server/scripture/store"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.object({ id: z.number().int().positive(), keep: z.boolean() })

/** POST /api/scripture/saved: keep one of the caller's own answers, or stop keeping it. */
export async function POST(request: Request) {
  if (!fromThisSite(request)) return jsonError("Not allowed.", 403)
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") return jsonError("Please sign in first.", 401)
  const parsed = await parseJson(request, schema)
  if ("response" in parsed) return parsed.response
  try {
    return (await keepAnswer(parsed.data.id, parsed.data.keep)) ? NextResponse.json({ saved: parsed.data.keep }) : jsonError("This answer no longer exists.", 404)
  } catch (error) {
    console.error("[scripture]", error)
    return jsonError("The answer couldn't be saved. Please try again.", 503)
  }
}
