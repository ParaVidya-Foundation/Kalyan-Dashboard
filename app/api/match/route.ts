import { NextResponse } from "next/server"
import { z } from "zod"
import { computeBirthChart } from "@/lib/astro/chart"
import { ashtakoota } from "@/lib/astro/matching"
import { birthInputSchema, chartOptionsSchema } from "@/lib/astro/schema"
import { handleRouteError, parseJson } from "@/lib/api-helpers"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const schema = z.object({ boy: birthInputSchema, girl: birthInputSchema, options: chartOptionsSchema })

function summary(chart: ReturnType<typeof computeBirthChart>) {
  const moon = chart.planets.find((p) => p.id === "Moon")!
  return {
    name: chart.input.name,
    ascendant: chart.ascendant.signName,
    moonSign: moon.signName,
    nakshatra: moon.nakshatra,
    pada: moon.pada,
    manglik: chart.manglik,
  }
}

/** POST /api/match — Ashtakoota guna milan plus Mangal dosha for two birth charts. */
export async function POST(request: Request) {
  const parsed = await parseJson(request, schema)
  if ("response" in parsed) return parsed.response
  const { boy, girl, options } = parsed.data
  try {
    const b = computeBirthChart(boy, options ?? {})
    const g = computeBirthChart(girl, options ?? {})
    const match = ashtakoota(
      { moonLon: b.planets.find((p) => p.id === "Moon")!.longitude },
      { moonLon: g.planets.find((p) => p.id === "Moon")!.longitude },
    )
    const bm = b.manglik.fromLagna || b.manglik.fromMoon
    const gm = g.manglik.fromLagna || g.manglik.fromMoon
    return NextResponse.json(
      {
        boy: summary(b),
        girl: summary(g),
        match,
        manglik: {
          boy: bm,
          girl: gm,
          compatible: bm === gm,
          note: bm === gm ? (bm ? "Both are Manglik: the dosha is mutually cancelled." : "Neither chart has Mangal dosha.") : "Only one partner is Manglik: consult remedies.",
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    )
  } catch (error) {
    return handleRouteError(error)
  }
}
