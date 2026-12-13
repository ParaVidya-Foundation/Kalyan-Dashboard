/**
 * Reads a computed BirthChart for display. Nothing here calculates a new astrological value:
 * every number comes from the engine, and the bands are the thresholds the app already states.
 * Client-safe.
 */
import { EXALTATION, NATURAL_RELATIONS, PLANET_IDS, SEVEN_PLANETS, SIGNS, type PlanetId, type SevenPlanet } from "@/lib/astro/constants"
import type { DashaPeriod } from "@/lib/astro/dasha"
import { norm360 } from "@/lib/astro/math"
import type { BirthChart } from "@/lib/astro/types"

export type Tone = "good" | "mid" | "weak"

/** Sarvashtakavarga bands used across the app: 28 or more strong, below 25 weak. */
export const savTone = (bindus: number): Tone => (bindus >= 28 ? "good" : bindus < 25 ? "weak" : "mid")

/** Shadbala: the BPHS minimum is the only line the text gives, so there are only two bands. */
export const shadbalaTone = (ratio: number): Tone => (ratio >= 1 ? "good" : "weak")

export type SignDignity = "exalted" | "own" | "friend" | "neutral" | "enemy" | "debilitated"

/** Dignity from the sign alone (as needed in divisional charts, where there are no degrees). Nodes: only exalted or debilitated. */
export function signDignity(id: PlanetId, sign: number): SignDignity | null {
  const lord = SIGNS[sign].lord
  if (lord === id) return "own"
  if (EXALTATION[id].sign === sign) return "exalted"
  if ((EXALTATION[id].sign + 6) % 12 === sign) return "debilitated"
  if (id === "Rahu" || id === "Ketu") return null
  return NATURAL_RELATIONS[id][lord]
}

export interface Placement {
  ascendant: number
  signs: Record<PlanetId, number>
}

/** Signs of the Lagna and planets in a divisional chart; null when the saved chart does not hold it. */
export function placementOf(chart: BirthChart, division: number): Placement | null {
  if (division === 1) return { ascendant: chart.ascendant.sign, signs: Object.fromEntries(chart.planets.map((p) => [p.id, p.sign])) as Record<PlanetId, number> }
  const v = chart.vargas[`D${division}`]
  return v ? { ascendant: v.ascendantSign, signs: v.planets } : null
}

export const houseIn = (p: Placement, sign: number) => ((sign - p.ascendant + 12) % 12) + 1

export interface PlacementDiff {
  id: PlanetId | "Ascendant"
  a: { sign: number; house: number }
  b: { sign: number; house: number }
  sameSign: boolean
  sameHouse: boolean
}

export function comparePlacements(a: Placement, b: Placement): PlacementDiff[] {
  const row = (id: PlacementDiff["id"], sa: number, sb: number): PlacementDiff => {
    const ha = houseIn(a, sa)
    const hb = houseIn(b, sb)
    return { id, a: { sign: sa, house: ha }, b: { sign: sb, house: hb }, sameSign: sa === sb, sameHouse: ha === hb }
  }
  return [row("Ascendant", a.ascendant, b.ascendant), ...PLANET_IDS.map((id) => row(id, a.signs[id], b.signs[id]))]
}

/** Elongation of the Moon from the Sun (0 = new, 180 = full) and the lit share of its disc. */
export function moonPhase(chart: BirthChart): { angle: number; lit: number; waxing: boolean } {
  const lon = (id: PlanetId) => chart.planets.find((p) => p.id === id)!.longitude
  const angle = norm360(lon("Moon") - lon("Sun"))
  return { angle, lit: (1 - Math.cos((angle * Math.PI) / 180)) / 2, waxing: angle < 180 }
}

export interface RankedPlanet {
  id: SevenPlanet
  ratio: number
}

/** Seven planets from the highest to the lowest share of their required Shadbala. */
export function shadbalaRanking(chart: BirthChart): RankedPlanet[] | null {
  const sb = chart.strength?.shadbala
  if (!sb) return null
  return SEVEN_PLANETS.map((id) => ({ id, ratio: sb.planets[id].ratio })).sort((x, y) => y.ratio - x.ratio)
}

/** Every index that holds the highest (or lowest) value, so ties are never hidden. */
export function extremes(values: readonly number[]): { max: number; maxAt: number[]; min: number; minAt: number[] } {
  const max = Math.max(...values)
  const min = Math.min(...values)
  const at = (v: number) => values.flatMap((x, i) => (x === v ? [i] : []))
  return { max, maxAt: at(max), min, minAt: at(min) }
}

/** Position of an instant inside a list of periods, 0 to 1; null outside. */
export function positionIn(periods: readonly Pick<DashaPeriod, "start" | "end">[], at: number): number | null {
  if (!periods.length) return null
  const start = Date.parse(periods[0].start)
  const end = Date.parse(periods[periods.length - 1].end)
  return at < start || at >= end ? null : (at - start) / (end - start)
}

/** The planet whose colour a dasha period takes: its own planet, its name, or the lord of its sign (Chara). */
export function periodPlanet(p: Pick<DashaPeriod, "lord" | "planet">): PlanetId {
  if (p.planet) return p.planet
  if ((PLANET_IDS as readonly string[]).includes(p.lord)) return p.lord as PlanetId
  return SIGNS.find((s) => s.name === p.lord)?.lord ?? "Sun"
}

/**
 * Angles (degrees) for labels around a circle, moved apart to at least `gap`.
 * The marks stay at the true degree; only the labels move.
 */
export function spreadAngles(angles: readonly number[], gap: number): number[] {
  const n = angles.length
  if (n < 2) return angles.slice()
  const step = Math.min(gap, 360 / n)
  const order = angles.map((a, i) => ({ i, a: norm360(a) })).sort((x, y) => x.a - y.a)
  for (let pass = 0; pass < 200; pass++) {
    let moved = false
    for (let k = 0; k < n; k++) {
      const cur = order[k]
      const next = order[(k + 1) % n]
      const d = next.a + (k === n - 1 ? 360 : 0) - cur.a
      if (d < step - 1e-6) {
        const push = (step - d) / 2
        cur.a -= push
        next.a += push
        moved = true
      }
    }
    if (!moved) break
  }
  const out = new Array<number>(n)
  for (const o of order) out[o.i] = norm360(o.a)
  return out
}
