/**
 * Bhava (house) division by the Sripati method, the basis of the Bhava Chalit chart and
 * of Bhava Bala.
 *
 * - Bhava madhya (house centre) of the 1st = ascendant, of the 10th = midheaven (MC);
 *   the 7th and 4th are their opposite points.
 * - Each quadrant between consecutive angles (1→4, 4→7, 7→10, 10→1, in zodiacal order)
 *   is divided into three equal parts, giving the other madhyas (Porphyry trisection).
 * - Bhava sandhi (start of a house) is the midpoint between the previous and the
 *   current madhya. A planet belongs to the bhava whose sandhi it has passed, up to the
 *   next sandhi.
 *
 * Whole-sign houses (`BirthChart.houses`) remain the default for everything else.
 * Client-safe: depends only on constants and math.
 */
import { PLANET_IDS, type PlanetId } from "./constants"
import { norm360 } from "./math"

export interface Bhavas {
  system: "sripati"
  /** Sidereal longitude of each bhava madhya, index 0 = 1st house. */
  madhya: number[]
  /** Sidereal longitude where each bhava begins (sandhi), index 0 = 1st house. */
  sandhi: number[]
}

/** Sripati bhavas from the sidereal ascendant and midheaven. */
export function sripatiBhavas(ascendant: number, midheaven: number): Bhavas {
  const asc = norm360(ascendant)
  const mc = norm360(midheaven)
  const angles = [asc, norm360(mc + 180), norm360(asc + 180), mc] // madhyas of houses 1, 4, 7, 10
  const madhya = new Array<number>(12)
  for (let q = 0; q < 4; q++) {
    const from = angles[q]
    const span = norm360(angles[(q + 1) % 4] - from)
    for (let k = 0; k < 3; k++) madhya[q * 3 + k] = norm360(from + (span * k) / 3)
  }
  const sandhi = madhya.map((m, i) => {
    const prev = madhya[(i + 11) % 12]
    return norm360(prev + norm360(m - prev) / 2)
  })
  return { system: "sripati", madhya, sandhi }
}

/** 1-based bhava containing a longitude: sandhi[n] ≤ lon < sandhi[n + 1], measured zodiacally. */
export function bhavaOf(longitude: number, bhavas: Bhavas): number {
  const lon = norm360(longitude)
  for (let i = 0; i < 12; i++) {
    const start = bhavas.sandhi[i]
    const width = norm360(bhavas.sandhi[(i + 1) % 12] - start)
    if (norm360(lon - start) < width) return i + 1
  }
  // Unreachable for a valid division (the twelve widths sum to 360°).
  throw new RangeError("bhavaOf: invalid bhava division")
}

export interface BhavaChalit extends Bhavas {
  /** Bhava (1–12) of each planet. */
  planets: Record<PlanetId, number>
}

export function bhavaChalit(ascendant: number, midheaven: number, planets: { id: PlanetId; longitude: number }[]): BhavaChalit {
  const b = sripatiBhavas(ascendant, midheaven)
  const placed = {} as Record<PlanetId, number>
  for (const id of PLANET_IDS) {
    const p = planets.find((x) => x.id === id)
    if (p) placed[id] = bhavaOf(p.longitude, b)
  }
  return { ...b, planets: placed }
}
