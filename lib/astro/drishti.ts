/**
 * Degree-based planetary aspect strength (sphuta drishti), in virupas (0–60), as used by
 * Drik Bala and Bhava Drishti Bala.
 *
 * Base formula (BPHS): with d = longitude of the aspected point − longitude of the
 * aspecting planet, measured zodiacally in [0, 360):
 *
 *   d <  30            0
 *   30  ≤ d < 60       (d − 30) / 2
 *   60  ≤ d < 90       d − 45                 (15 → 45)
 *   90  ≤ d < 120      (120 − d) / 2 + 30     (45 → 30)
 *   120 ≤ d < 150      150 − d                (30 → 0)
 *   150 ≤ d < 180      (d − 150) × 2          (0 → 60)
 *   180 ≤ d < 300      (300 − d) / 2          (60 → 0)
 *   300 ≤ d            0
 *
 * This reproduces the classical house values: ¼ (15) on the 3rd and 10th, ½ (30) on the
 * 5th and 9th, ¾ (45) on the 4th and 8th, full (60) on the 7th; it is continuous.
 *
 * Special aspects (`sphutaDrishti`): a fixed amount is added over the whole 30° range
 * that ends at the special-aspect house: Mars +15 for 90 ≤ d < 120 and 210 ≤ d < 240;
 * Jupiter +30 for 120 ≤ d < 150 and 240 ≤ d < 270; Saturn +45 for 60 ≤ d < 90 and
 * 270 ≤ d < 300. Each special aspect is then full (60) at its exact distance, and the
 * value can exceed 60 inside those ranges. This is B.V. Raman's procedure (Graha and
 * Bhava Balas); with it the engine reproduces that book's Drik Bala for all seven planets
 * (see __tests__/strength.test.ts). Rahu and Ketu have no sphuta drishti here.
 *
 * Client-safe: depends only on constants and math.
 */
import { SEVEN_PLANETS, type SevenPlanet } from "./constants"
import { norm360 } from "./math"

/** Base aspect value in virupas for a zodiacal distance d (degrees) from aspecting planet to aspected point. */
export function drishtiBase(distance: number): number {
  const d = norm360(distance)
  if (d < 30) return 0
  if (d < 60) return (d - 30) / 2
  if (d < 90) return d - 45
  if (d < 120) return (120 - d) / 2 + 30
  if (d < 150) return 150 - d
  if (d < 180) return (d - 150) * 2
  if (d < 300) return (300 - d) / 2
  return 0
}

const SPECIAL: Partial<Record<SevenPlanet, { add: number; ranges: [number, number][] }>> = {
  Mars: { add: 15, ranges: [[90, 120], [210, 240]] },
  Jupiter: { add: 30, ranges: [[120, 150], [240, 270]] },
  Saturn: { add: 45, ranges: [[60, 90], [270, 300]] },
}

/** Aspect value in virupas including the special aspects of Mars, Jupiter and Saturn (may exceed 60). */
export function sphutaDrishti(planet: SevenPlanet, distance: number): number {
  const d = norm360(distance)
  const s = SPECIAL[planet]
  const extra = s && s.ranges.some(([a, b]) => d >= a && d < b) ? s.add : 0
  return drishtiBase(d) + extra
}

/** Base aspect of a planet at `fromLon` on a point at `toLon`, virupas. */
export function drishtiOn(fromLon: number, toLon: number): number {
  return drishtiBase(toLon - fromLon)
}

/**
 * Base aspect of every one of the seven planets on every other (`table[a][b]` = a's
 * aspect on b), virupas. A planet does not aspect itself.
 */
export function drishtiTable(longitudes: Record<SevenPlanet, number>): Record<SevenPlanet, Partial<Record<SevenPlanet, number>>> {
  const out = {} as Record<SevenPlanet, Partial<Record<SevenPlanet, number>>>
  for (const a of SEVEN_PLANETS) {
    out[a] = {}
    for (const b of SEVEN_PLANETS) if (a !== b) out[a][b] = drishtiOn(longitudes[a], longitudes[b])
  }
  return out
}

/** Base aspect of each of the seven planets on a point (e.g. a bhava madhya), virupas. */
export function drishtiOnPoint(longitudes: Record<SevenPlanet, number>, point: number): Record<SevenPlanet, number> {
  const out = {} as Record<SevenPlanet, number>
  for (const a of SEVEN_PLANETS) out[a] = drishtiOn(longitudes[a], point)
  return out
}
