import type { PlanetId } from "@/lib/astro/constants"
import type { BirthChart } from "@/lib/astro/types"
import { formatDms } from "@/lib/astro/math"

export interface ChartPlanet {
  id: PlanetId
  abbr: string
  sign: number
  retrograde?: boolean
  degreeLabel?: string
}

export const PLANET_COLORS: Record<string, string> = {
  Sun: "#D97706",
  Moon: "#2563EB",
  Mars: "#DC2626",
  Mercury: "#059669",
  Jupiter: "#7C3AED",
  Venus: "#DB2777",
  Saturn: "#475569",
  Rahu: "#6D28D9",
  Ketu: "#4F46E5",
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
      degreeLabel: withDegrees ? formatDms(p.degree, false) : undefined,
    })),
  }
}
