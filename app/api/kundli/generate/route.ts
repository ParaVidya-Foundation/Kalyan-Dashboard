import { NextResponse } from "next/server"
import { computeBirthChart } from "@/lib/astro/chart"
import { generateRequestSchema } from "@/lib/astro/schema"
import { handleRouteError, jsonError, parseJson } from "@/lib/api-helpers"
import { tooMany } from "@/lib/server/rate-limit"
import { getSessionUser } from "@/lib/server/session"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST /api/kundli/generate — compute a full sidereal birth chart. Signed-in users only (401 otherwise). */
export async function POST(request: Request) {
  const user = await getSessionUser().catch(() => null)
  if (user?.status !== "active") return jsonError("Please sign in to generate a Kundli.", 401)
  const limited = tooMany(request, "calculation", user.id)
  if (limited) return limited
  const parsed = await parseJson(request, generateRequestSchema)
  if ("response" in parsed) return parsed.response
  const { options, ...input } = parsed.data
  try {
    const chart = computeBirthChart(input, options ?? {})
    return NextResponse.json(chart, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return handleRouteError(error)
  }
}
