import type { PlanetId } from "@/lib/astro/constants"
import type { BirthChart } from "@/lib/astro/types"

export interface ChartPlanet {
  id: PlanetId
  abbr: string
  sign: number
  retrograde?: boolean
  degreeLabel?: string
}

export { PLANET_COLORS } from "@/lib/viz/planets"

/** What the reader has picked in a chart: a whole sign (house) or one planet. */
export type ChartSelection = { kind: "sign"; sign: number } | { kind: "planet"; id: PlanetId } | null

/** Turns a diagram into an interactive one. Without it the diagrams draw exactly as a static picture. */
export interface ChartInteraction {
  selection: ChartSelection
  onSelect: (s: ChartSelection) => void
  /** Pointer and focus handlers that open a tooltip for a sign or planet. */
  tip: (s: NonNullable<ChartSelection>) => Record<string, unknown>
  /** Spoken name of a sign's house or of a planet. */
  describe: (s: NonNullable<ChartSelection>) => string
  /** Signs to light up, e.g. those a chosen planet aspects. */
  lit?: { signs: readonly number[]; color: string }
  /** Numbers by sign, drawn instead of planets (Ashtakavarga bindus), with the fill of each sign. */
  values?: readonly number[]
  fill?: (sign: number) => string
}

/** Planet names as drawn in charts when the user chooses Hindi. */
export const PLANET_HINDI: Record<PlanetId, string> = {
  Sun: "सूर्य",
  Moon: "चंद्र",
  Mars: "मंगल",
  Mercury: "बुध",
  Jupiter: "गुरु",
  Venus: "शुक्र",
  Saturn: "शनि",
  Rahu: "राहु",
  Ketu: "केतु",
}

/** Planets of a divisional chart (D1 includes degrees). */
export function chartPlanets(chart: BirthChart, division = 1, withDegrees = false): { ascendantSign: number; planets: ChartPlanet[] } {
  const varga = chart.vargas[`D${division}`]
  return {
    ascendantSign: varga ? varga.ascendantSign : chart.ascendant.sign,
    planets: chart.planets.map((p) => ({
      id: p.id,
      abbr: p.abbr,
      sign: varga ? varga.planets[p.id] : p.sign,
      retrograde: p.retrograde,
      degreeLabel: withDegrees ? `${Math.floor(p.degree)}°` : undefined,
    })),
  }
}
