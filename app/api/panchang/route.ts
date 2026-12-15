import { NextResponse } from "next/server"
import { z } from "zod"
import { computeDay } from "@/lib/astro/day"
import { birthInputSchema, placeSchema } from "@/lib/astro/schema"
import { handleRouteError, parseJson } from "@/lib/api-helpers"
import { tooMany } from "@/lib/server/rate-limit"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.object({
  date: birthInputSchema.shape.date,
  place: placeSchema,
  ayanamsa: z.enum(["lahiri", "raman", "krishnamurti", "fagan_bradley"]).optional(),
})

/** POST /api/panchang — the Panchang of a day at a place, sunrise to sunrise. Open to guests. */
export async function POST(request: Request) {
  const limited = tooMany(request, "calculation")
  if (limited) return limited
  const parsed = await parseJson(request, schema)
  if ("response" in parsed) return parsed.response
  try {
    const { date, place, ayanamsa } = parsed.data
    return NextResponse.json(computeDay(date, place, ayanamsa), { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return handleRouteError(error)
  }
}
