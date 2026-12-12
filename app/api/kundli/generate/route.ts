import { NextResponse } from "next/server"
import { computeBirthChart } from "@/lib/astro/chart"
import { generateRequestSchema } from "@/lib/astro/schema"
import { handleRouteError, parseJson } from "@/lib/api-helpers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

/** POST /api/kundli/generate — compute a full sidereal birth chart. */
export async function POST(request: Request) {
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
