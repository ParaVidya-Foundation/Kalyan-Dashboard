/**
 * Dasha (planetary period) systems: Vimshottari, Yogini and Jaimini Chara.
 */
import { NAKSHATRA_SPAN, SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, type PlanetId } from "./constants"
import { norm360 } from "./math"

/** Length of a dasha year in days (sidereal-solar convention used by most software). */
export const DASHA_YEAR_DAYS = 365.25
const DAY_MS = 86400000

export interface DashaPeriod {
  /** Ruling planet (Vimshottari), yogini name (Yogini) or sign name (Chara). */
  lord: string
  /** Planet associated with the period, when meaningful. */
  planet?: PlanetId
  start: string
  end: string
  years: number
  sub?: DashaPeriod[]
}

function addYears(ms: number, years: number): number {
  return ms + years * DASHA_YEAR_DAYS * DAY_MS
}

function iso(ms: number): string {
  return new Date(ms).toISOString()
}

export interface NakshatraBalance {
  nakshatraIndex: number
  /** Fraction of the nakshatra already traversed at birth, 0..1. */
  elapsed: number
}

export function moonNakshatraBalance(moonLon: number): NakshatraBalance {
  const lon = norm360(moonLon)
  const nakshatraIndex = Math.floor(lon / NAKSHATRA_SPAN) % 27
  const elapsed = (lon - nakshatraIndex * NAKSHATRA_SPAN) / NAKSHATRA_SPAN
  return { nakshatraIndex, elapsed }
}

// ---------------------------------------------------------------- Vimshottari

function vimshottariSub(lord: PlanetId, startMs: number, totalYears: number, depth: number): DashaPeriod[] {
  const startIdx = VIMSHOTTARI_ORDER.indexOf(lord)
  const out: DashaPeriod[] = []
  let cursor = startMs
  for (let i = 0; i < 9; i++) {
    const sub = VIMSHOTTARI_ORDER[(startIdx + i) % 9]
    const years = (totalYears * VIMSHOTTARI_YEARS[sub]) / 120
    const end = addYears(cursor, years)
    out.push({
      lord: sub,
      planet: sub,
      start: iso(cursor),
      end: iso(end),
      years,
      sub: depth > 1 ? vimshottariSub(sub, cursor, years, depth - 1) : undefined,
    })
    cursor = end
  }
  return out
}

/**
 * Vimshottari dasha from the Moon's sidereal longitude.
 * Returns the full 120-year cycle beginning with the birth mahadasha
 * (its `start` is the theoretical start before birth). `depth` 2 (the default,
 * used in stored charts) includes antardashas; 3 adds pratyantardashas, which
 * {@link withPratyantardashas} can also derive later to keep payloads small.
 */
export function vimshottariDasha(moonLon: number, birth: Date, depth = 2): { balanceYears: number; periods: DashaPeriod[] } {
  const { nakshatraIndex, elapsed } = moonNakshatraBalance(moonLon)
  const firstLord = VIMSHOTTARI_ORDER[nakshatraIndex % 9]
  const firstYears = VIMSHOTTARI_YEARS[firstLord]
  const balanceYears = firstYears * (1 - elapsed)
  const cycleStart = addYears(birth.getTime(), -firstYears * elapsed)
  // With a 120-year total the top level yields full mahadasha lengths.
  const periods = vimshottariSub(firstLord, cycleStart, 120, depth)
  return { balanceYears, periods }
}

/** Copy of Vimshottari mahadashas with pratyantardashas filled in under every antardasha. */
export function withPratyantardashas(periods: DashaPeriod[]): DashaPeriod[] {
  return periods.map((md) => ({
    ...md,
    sub: md.sub?.map((ad) =>
      ad.sub?.length ? ad : { ...ad, sub: vimshottariSub(ad.lord as PlanetId, Date.parse(ad.start), ad.years, 1) },
    ),
  }))
}

// ---------------------------------------------------------------- Yogini

export const YOGINIS: { name: string; planet: PlanetId; years: number }[] = [
  { name: "Mangala", planet: "Moon", years: 1 },
  { name: "Pingala", planet: "Sun", years: 2 },
  { name: "Dhanya", planet: "Jupiter", years: 3 },
  { name: "Bhramari", planet: "Mars", years: 4 },
  { name: "Bhadrika", planet: "Mercury", years: 5 },
  { name: "Ulka", planet: "Saturn", years: 6 },
  { name: "Siddha", planet: "Venus", years: 7 },
  { name: "Sankata", planet: "Rahu", years: 8 },
]

function yoginiSub(startIdx: number, startMs: number, totalYears: number): DashaPeriod[] {
  const out: DashaPeriod[] = []
  let cursor = startMs
  for (let i = 0; i < 8; i++) {
    const y = YOGINIS[(startIdx + i) % 8]
    const years = (totalYears * y.years) / 36
    const end = addYears(cursor, years)
    out.push({ lord: y.name, planet: y.planet, start: iso(cursor), end: iso(end), years })
    cursor = end
  }
  return out
}

/** Yogini dasha: starting yogini = (janma nakshatra number + 3) mod 8. Covers ~120 years. */
export function yoginiDasha(moonLon: number, birth: Date): { balanceYears: number; periods: DashaPeriod[] } {
  const { nakshatraIndex, elapsed } = moonNakshatraBalance(moonLon)
  const startIdx = (nakshatraIndex + 1 + 3 - 1) % 8 // 1-based nakshatra +3, remainder 1 → Mangala
  const first = YOGINIS[startIdx]
  const balanceYears = first.years * (1 - elapsed)
  let cursor = addYears(birth.getTime(), -first.years * elapsed)
  const endLimit = addYears(birth.getTime(), 120)
  const periods: DashaPeriod[] = []
  let i = 0
  while (cursor < endLimit) {
    const y = YOGINIS[(startIdx + i) % 8]
    const end = addYears(cursor, y.years)
    periods.push({
      lord: y.name,
      planet: y.planet,
      start: iso(cursor),
      end: iso(end),
      years: y.years,
      sub: yoginiSub((startIdx + i) % 8, cursor, y.years),
    })
    cursor = end
    i++
  }
  return { balanceYears, periods }
}

// ---------------------------------------------------------------- Chara (Jaimini, K.N. Rao method)

/** Signs counted zodiacally (savya) for Chara dasha; the others count in reverse. */
const SAVYA_SIGNS = new Set([0, 1, 2, 6, 7, 8])

export interface CharaInput {
  ascSign: number
  /** Sign index occupied by each planet. */
  planetSigns: Record<PlanetId, number>
  /** Longitude within sign, used as a final tie-break for dual lordship. */
  planetDegrees: Record<PlanetId, number>
  /** Whether each planet is exalted. */
  exalted: Record<PlanetId, boolean>
}

function countSigns(from: number, to: number, forward: boolean): number {
  return forward ? ((to - from + 12) % 12) + 1 : ((from - to + 12) % 12) + 1
}

function planetsInSign(input: CharaInput, sign: number): number {
  return (Object.keys(input.planetSigns) as PlanetId[]).filter((p) => input.planetSigns[p] === sign).length
}

/** Lord used for Chara dasha length, resolving the dual lordship of Scorpio and Aquarius. */
function charaLordSign(sign: number, input: CharaInput): number | "both-own" {
  const pair: [PlanetId, PlanetId] | null = sign === 7 ? ["Mars", "Ketu"] : sign === 10 ? ["Saturn", "Rahu"] : null
  if (!pair) return input.planetSigns[SIGNS[sign].lord]
  const [a, b] = pair
  const aIn = input.planetSigns[a] === sign
  const bIn = input.planetSigns[b] === sign
  if (aIn && bIn) return "both-own"
  if (aIn) return input.planetSigns[b]
  if (bIn) return input.planetSigns[a]
  const na = planetsInSign(input, input.planetSigns[a])
  const nb = planetsInSign(input, input.planetSigns[b])
  if (na !== nb) return na > nb ? input.planetSigns[a] : input.planetSigns[b]
  if (input.exalted[a] !== input.exalted[b]) return input.exalted[a] ? input.planetSigns[a] : input.planetSigns[b]
  return input.planetDegrees[a] >= input.planetDegrees[b] ? input.planetSigns[a] : input.planetSigns[b]
}

export function charaDashaYears(sign: number, input: CharaInput): number {
  const lordSign = charaLordSign(sign, input)
  if (lordSign === "both-own") return 12
  const n = countSigns(sign, lordSign, SAVYA_SIGNS.has(sign)) - 1
  return n === 0 ? 12 : n
}

export function charaDasha(input: CharaInput, birth: Date): { direction: "forward" | "reverse"; periods: DashaPeriod[] } {
  const ninth = (input.ascSign + 8) % 12
  const forward = SAVYA_SIGNS.has(ninth)
  const order = Array.from({ length: 12 }, (_, i) => (forward ? (input.ascSign + i) % 12 : (input.ascSign - i + 12) % 12))
  const firstCycle = order.map((s) => charaDashaYears(s, input))
  const periods: DashaPeriod[] = []
  let cursor = birth.getTime()
  const endLimit = addYears(birth.getTime(), 120)
  for (let cycle = 0; cycle < 3 && cursor < endLimit; cycle++) {
    for (let i = 0; i < 12 && cursor < endLimit; i++) {
      const sign = order[i]
      const years = cycle === 0 ? firstCycle[i] : cycle === 1 ? 12 - firstCycle[i] : firstCycle[i]
      if (years <= 0) continue
      const end = addYears(cursor, years)
      // Antardashas: 12 equal parts beginning from the next sign in dasha direction, ending with the sign itself.
      const sub: DashaPeriod[] = []
      let subCursor = cursor
      for (let k = 1; k <= 12; k++) {
        const s = forward ? (sign + k) % 12 : (sign - k + 12) % 12
        const subEnd = addYears(subCursor, years / 12)
        sub.push({ lord: SIGNS[s].name, start: iso(subCursor), end: iso(subEnd), years: years / 12 })
        subCursor = subEnd
      }
      periods.push({ lord: SIGNS[sign].name, start: iso(cursor), end: iso(end), years, sub })
      cursor = end
    }
  }
  return { direction: forward ? "forward" : "reverse", periods }
}

/** Find the active period chain (maha → antar → pratyantar) at a given instant. */
export function activePeriods(periods: DashaPeriod[], at: Date): DashaPeriod[] {
  const t = at.toISOString()
  const chain: DashaPeriod[] = []
  let level: DashaPeriod[] | undefined = periods
  while (level) {
    const p: DashaPeriod | undefined = level.find((x) => x.start <= t && t < x.end)
    if (!p) break
    chain.push(p)
    level = p.sub
  }
  return chain
}
