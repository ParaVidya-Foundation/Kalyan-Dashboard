/**
 * Parashari Ashtakavarga (BPHS as tabulated by B.V. Raman). Tables list, for each planet's Bhinnashtakavarga,
 * the houses (counted from each contributor) that receive a benefic point (bindu).
 * Totals: Sun 48, Moon 49, Mars 39, Mercury 54, Jupiter 56, Venus 52, Saturn 39 → SAV 337.
 * Other traditions differ in four rows of the Moon and Venus tables (see K18 in
 * docs/astro-conventions.md); this table is unchanged.
 */
import type { SevenPlanet } from "./constants"

export type Contributor = SevenPlanet | "Lagna"
export const CONTRIBUTORS: Contributor[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Lagna"]

export const BAV_TABLE: Record<SevenPlanet, Record<Contributor, number[]>> = {
  Sun: {
    Sun: [1, 2, 4, 7, 8, 9, 10, 11],
    Moon: [3, 6, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [3, 5, 6, 9, 10, 11, 12],
    Jupiter: [5, 6, 9, 11],
    Venus: [6, 7, 12],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [3, 4, 6, 10, 11, 12],
  },
  Moon: {
    Sun: [3, 6, 7, 8, 10, 11],
    Moon: [1, 3, 6, 7, 10, 11],
    Mars: [2, 3, 5, 6, 9, 10, 11],
    Mercury: [1, 3, 4, 5, 7, 8, 10, 11],
    Jupiter: [1, 4, 7, 8, 10, 11, 12],
    Venus: [3, 4, 5, 7, 9, 10, 11],
    Saturn: [3, 5, 6, 11],
    Lagna: [3, 6, 10, 11],
  },
  Mars: {
    Sun: [3, 5, 6, 10, 11],
    Moon: [3, 6, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [3, 5, 6, 11],
    Jupiter: [6, 10, 11, 12],
    Venus: [6, 8, 11, 12],
    Saturn: [1, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 3, 6, 10, 11],
  },
  Mercury: {
    Sun: [5, 6, 9, 11, 12],
    Moon: [2, 4, 6, 8, 10, 11],
    Mars: [1, 2, 4, 7, 8, 9, 10, 11],
    Mercury: [1, 3, 5, 6, 9, 10, 11, 12],
    Jupiter: [6, 8, 11, 12],
    Venus: [1, 2, 3, 4, 5, 8, 9, 11],
    Saturn: [1, 2, 4, 7, 8, 9, 10, 11],
    Lagna: [1, 2, 4, 6, 8, 10, 11],
  },
  Jupiter: {
    Sun: [1, 2, 3, 4, 7, 8, 9, 10, 11],
    Moon: [2, 5, 7, 9, 11],
    Mars: [1, 2, 4, 7, 8, 10, 11],
    Mercury: [1, 2, 4, 5, 6, 9, 10, 11],
    Jupiter: [1, 2, 3, 4, 7, 8, 10, 11],
    Venus: [2, 5, 6, 9, 10, 11],
    Saturn: [3, 5, 6, 12],
    Lagna: [1, 2, 4, 5, 6, 7, 9, 10, 11],
  },
  Venus: {
    Sun: [8, 11, 12],
    Moon: [1, 2, 3, 4, 5, 8, 9, 11, 12],
    Mars: [3, 5, 6, 9, 11, 12],
    Mercury: [3, 5, 6, 9, 11],
    Jupiter: [5, 8, 9, 10, 11],
    Venus: [1, 2, 3, 4, 5, 8, 9, 10, 11],
    Saturn: [3, 4, 5, 8, 9, 10, 11],
    Lagna: [1, 2, 3, 4, 5, 8, 9, 11],
  },
  Saturn: {
    Sun: [1, 2, 4, 7, 8, 10, 11],
    Moon: [3, 6, 11],
    Mars: [3, 5, 6, 10, 11, 12],
    Mercury: [6, 8, 9, 10, 11, 12],
    Jupiter: [5, 6, 11, 12],
    Venus: [6, 11, 12],
    Saturn: [3, 5, 6, 11],
    Lagna: [1, 3, 4, 6, 10, 11],
  },
}

export interface Ashtakavarga {
  /** Bindus per sign (index 0 = Aries) for each planet's BAV. */
  bav: Record<SevenPlanet, number[]>
  /** Sarvashtakavarga: sum of the seven BAVs per sign. */
  sav: number[]
}

/** A BAV rule table: for each planet, the houses counted from each contributor that give a bindu. */
export type BavTable = Record<SevenPlanet, Record<Contributor, readonly number[]>>

export function computeAshtakavarga(signs: Record<Contributor, number>, table: BavTable = BAV_TABLE): Ashtakavarga {
  const bav = {} as Record<SevenPlanet, number[]>
  const sav = new Array<number>(12).fill(0)
  for (const planet of Object.keys(table) as SevenPlanet[]) {
    const row = new Array<number>(12).fill(0)
    for (const contributor of CONTRIBUTORS) {
      for (const house of table[planet][contributor]) {
        row[(signs[contributor] + house - 1) % 12] += 1
      }
    }
    bav[planet] = row
    row.forEach((v, i) => (sav[i] += v))
  }
  return { bav, sav }
}

/** Contributor signs (0 = Aries) for a chart: the seven planets' signs and the Lagna's sign. */
export function ashtakavargaSigns(ascSign: number, planets: readonly { id: string; sign: number }[]): Record<Contributor, number> {
  const out = { Lagna: ascSign } as Record<Contributor, number>
  for (const p of planets) if ((CONTRIBUTORS as string[]).includes(p.id)) out[p.id as SevenPlanet] = p.sign
  for (const c of CONTRIBUTORS) if (!Number.isInteger(out[c])) throw new RangeError(`ashtakavargaSigns: no sign for ${c}`)
  return out
}

/**
 * Prastaraka (detailed) Ashtakavarga: for each planet's BAV, which contributors gave a
 * bindu in each sign (1) and which did not (0). Summing a planet's eight rows gives its BAV.
 * The kakshya test of a transit reads this table.
 */
export function computePrastaraka(signs: Record<Contributor, number>, table: BavTable = BAV_TABLE): Record<SevenPlanet, Record<Contributor, number[]>> {
  const out = {} as Record<SevenPlanet, Record<Contributor, number[]>>
  for (const planet of Object.keys(table) as SevenPlanet[]) {
    const rows = {} as Record<Contributor, number[]>
    for (const contributor of CONTRIBUTORS) {
      const row = new Array<number>(12).fill(0)
      for (const house of table[planet][contributor]) row[(signs[contributor] + house - 1) % 12] = 1
      rows[contributor] = row
    }
    out[planet] = rows
  }
  return out
}

/**
 * Trikona Shodhana: in each group of trine signs (Ar/Le/Sg, Ta/Vi/Cp, Ge/Li/Aq, Cn/Sc/Pi)
 * subtract the group's smallest count from all three (so a group with a 0 is unchanged).
 */
export function trikonaShodhana(bav: readonly number[]): number[] {
  const out = bav.slice()
  for (let g = 0; g < 4; g++) {
    const group = [g, g + 4, g + 8]
    const min = Math.min(...group.map((i) => bav[i]))
    for (const i of group) out[i] = bav[i] - min
  }
  return out
}

/** Sign pairs owned by one planet, as [sign, sign]: Mars, Venus, Mercury, Jupiter, Saturn. Leo and Cancer have no pair. */
export const EKADHIPATYA_PAIRS: readonly (readonly [number, number])[] = [
  [0, 7],
  [1, 6],
  [2, 5],
  [8, 11],
  [9, 10],
]

/**
 * Which signs count as occupied for Ekadhipatya Shodhana: any sign holding one of the seven
 * planets or the Lagna. Rahu and Ketu are not counted (the worked examples used for
 * verification do not settle them; see docs/astro-conventions.md).
 */
export function occupiedSigns(signs: Record<Contributor, number>): boolean[] {
  const occ = new Array<boolean>(12).fill(false)
  for (const c of CONTRIBUTORS) occ[signs[c]] = true
  return occ
}

/**
 * Ekadhipatya Shodhana, applied after Trikona Shodhana, to each pair of signs with one lord:
 * - either sign has 0, or both are occupied: no change;
 * - both empty: equal counts both become 0, otherwise both become the smaller count;
 * - one occupied: if it has more, or the same, the empty sign becomes 0; if it has fewer,
 *   the empty sign is reduced to the occupied sign's count.
 * Verified against the book's Shodhya Pindas (P.V.R. Narasimha Rao, chart 7).
 */
export function ekadhipatyaShodhana(bav: readonly number[], occupied: readonly boolean[]): number[] {
  const out = bav.slice()
  for (const [x, y] of EKADHIPATYA_PAIRS) {
    const a = out[x]
    const b = out[y]
    if (a === 0 || b === 0 || (occupied[x] && occupied[y])) continue
    if (!occupied[x] && !occupied[y]) {
      const v = a === b ? 0 : Math.min(a, b)
      out[x] = v
      out[y] = v
      continue
    }
    const [full, empty] = occupied[x] ? [x, y] : [y, x]
    out[empty] = out[full] < out[empty] ? out[full] : 0
  }
  return out
}

/** Rasi multipliers (Rasi Gunakara), Aries … Pisces. */
export const RASI_MULTIPLIERS: readonly number[] = [7, 10, 8, 4, 10, 5, 7, 8, 9, 5, 11, 12]
/** Graha multipliers (Graha Gunakara). */
export const GRAHA_MULTIPLIERS: Readonly<Record<SevenPlanet, number>> = { Sun: 5, Moon: 5, Mars: 8, Mercury: 5, Jupiter: 10, Venus: 7, Saturn: 5 }

export interface Pinda {
  /** Σ reduced bindus × rasi multiplier of the sign. */
  rasi: number
  /** Σ over the seven planets of (reduced bindus in the planet's sign × the planet's multiplier). */
  graha: number
  /** Rasi Pinda + Graha Pinda. */
  shodhya: number
}

/** Rasi, Graha and Shodhya Pinda of one reduced (Shodhita) BAV. */
export function shodhyaPinda(reduced: readonly number[], signs: Record<Contributor, number>): Pinda {
  const rasi = reduced.reduce((s, v, i) => s + v * RASI_MULTIPLIERS[i], 0)
  let graha = 0
  for (const p of Object.keys(GRAHA_MULTIPLIERS) as SevenPlanet[]) graha += reduced[signs[p]] * GRAHA_MULTIPLIERS[p]
  return { rasi, graha, shodhya: rasi + graha }
}

export interface AshtakavargaReduction {
  /** BAV after Trikona Shodhana. */
  trikona: Record<SevenPlanet, number[]>
  /** BAV after Trikona and Ekadhipatya Shodhana. */
  reduced: Record<SevenPlanet, number[]>
  pinda: Record<SevenPlanet, Pinda>
}

/** Both Shodhanas and the Pindas for every planet's BAV. */
export function reduceAshtakavarga(av: Ashtakavarga, signs: Record<Contributor, number>): AshtakavargaReduction {
  const occ = occupiedSigns(signs)
  const trikona = {} as Record<SevenPlanet, number[]>
  const reduced = {} as Record<SevenPlanet, number[]>
  const pinda = {} as Record<SevenPlanet, Pinda>
  for (const p of Object.keys(BAV_TABLE) as SevenPlanet[]) {
    trikona[p] = trikonaShodhana(av.bav[p])
    reduced[p] = ekadhipatyaShodhana(trikona[p], occ)
    pinda[p] = shodhyaPinda(reduced[p], signs)
  }
  return { trikona, reduced, pinda }
}

/** Kakshya lords in order within each sign (eight parts of 3°45′). */
export const KAKSHYA_LORDS: readonly Contributor[] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon", "Lagna"]

/** Kakshya (0–7) of a sidereal longitude and its lord. */
export function kakshya(longitude: number): { index: number; lord: Contributor } {
  const within = ((longitude % 30) + 30) % 30
  const index = Math.min(7, Math.floor(within / 3.75))
  return { index, lord: KAKSHYA_LORDS[index] }
}
