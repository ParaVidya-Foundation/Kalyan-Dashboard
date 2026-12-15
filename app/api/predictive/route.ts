import { NextResponse } from "next/server"
import { z } from "zod"
import { computeBirthChart } from "@/lib/astro/chart"
import { computeTransits, computeVarshaphala } from "@/lib/astro/predictive"
import { computePredictions } from "@/lib/astro/prediction/engine"
import { birthInputSchema, chartOptionsSchema } from "@/lib/astro/schema"
import { handleRouteError, jsonError, parseJson } from "@/lib/api-helpers"
import { tooMany } from "@/lib/server/rate-limit"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("transits"),
    input: birthInputSchema,
    options: chartOptionsSchema,
    at: z.string().datetime().optional(),
  }),
  z.object({
    kind: z.literal("varshaphala"),
    input: birthInputSchema,
    options: chartOptionsSchema,
    year: z.number().int().min(1800).max(2300),
  }),
  z.object({
    kind: z.literal("predictions"),
    input: birthInputSchema,
    options: chartOptionsSchema,
    /** Range to search for timing windows; defaults: now to 20 years later. At most 60 years. */
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    categories: z.array(z.enum(["marriage", "career"])).min(1).optional(),
  }),
])

const YEAR_MS = 365.25 * 86400000

/** POST /api/predictive — transits (gochara), Tajika annual chart (varshaphala) or rule-based predictions. */
export async function POST(request: Request) {
  const limited = tooMany(request, "calculation")
  if (limited) return limited
  const parsed = await parseJson(request, schema)
  if ("response" in parsed) return parsed.response
  const body = parsed.data
  try {
    const natal = computeBirthChart(body.input, body.options ?? {})
    let result
    if (body.kind === "transits") result = computeTransits(natal, body.at ? new Date(body.at) : new Date())
    else if (body.kind === "varshaphala") result = computeVarshaphala(natal, body.year)
    else {
      const from = body.from ? new Date(body.from) : new Date()
      const to = body.to ? new Date(body.to) : new Date(from.getTime() + 20 * YEAR_MS)
      if (to.getTime() - from.getTime() > 60 * YEAR_MS) {
        return jsonError("The prediction range is limited to 60 years.", 400)
      }
      result = computePredictions(natal, { from, to, categories: body.categories })
    }
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return handleRouteError(error)
  }
}
