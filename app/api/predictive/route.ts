import { NextResponse } from "next/server"
import { z } from "zod"
import { computeBirthChart } from "@/lib/astro/chart"
import { computeTransits, computeVarshaphala } from "@/lib/astro/predictive"
import { birthInputSchema, chartOptionsSchema } from "@/lib/astro/schema"
import { handleRouteError, parseJson } from "@/lib/api-helpers"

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
])

/** POST /api/predictive — transits (gochara) or Tajika annual chart (varshaphala). */
export async function POST(request: Request) {
  const parsed = await parseJson(request, schema)
  if ("response" in parsed) return parsed.response
  const body = parsed.data
  try {
    const natal = computeBirthChart(body.input, body.options ?? {})
    const result =
      body.kind === "transits"
        ? computeTransits(natal, body.at ? new Date(body.at) : new Date())
        : computeVarshaphala(natal, body.year)
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return handleRouteError(error)
  }
}
