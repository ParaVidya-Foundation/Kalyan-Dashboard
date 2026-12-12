/**
 * Dasha (planetary period) systems: Vimshottari, Yogini and Jaimini Chara (K.N. Rao).
 *
 * Every period is stored as ISO start/end instants plus its length in dasha years. The
 * dasha year (how many days one dasha year lasts) is an explicit option: see
 * {@link DASHA_YEARS}. Sub-periods are always derived from their parent's actual
 * start/end, so they inherit whatever year length the parent was built with.
 *
 * Client-safe: depends only on constants and math.
 */
import { NAKSHATRA_SPAN, SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, type PlanetId } from "./constants"
import { norm360 } from "./math"

/** Default length of a dasha year in days (Julian year, 365.25). */
export const DASHA_YEAR_DAYS = 365.25
const DAY_MS = 86400000

/** Dasha year conventions. */
export type DashaYearId = "julian" | "sidereal" | "tropical" | "savana"

export const DASHA_YEARS: Readonly<Record<DashaYearId, { days: number; label: string }>> = Object.freeze({
  julian: { days: 365.25, label: "Julian year (365.25 days)" },
  // Mean sidereal year at J2000 (Earth's orbital period relative to the stars).
  sidereal: { days: 365.256363, label: "Sidereal year (365.2564 days)" },
  // Mean tropical year at J2000 (equinox to equinox).
  tropical: { days: 365.24219, label: "Tropical year (365.2422 days)" },
  savana: { days: 360, label: "Savana year (360 days)" },
})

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

function addYears(ms: number, years: number, yearDays: number): number {
  return ms + years * yearDays * DAY_MS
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

/**
 * Split a period into consecutive parts proportional to `weights`, using the parent's
 * actual start and end, so the parts tile the parent exactly whatever the year length.
 */
function splitPeriod(parent: Pick<DashaPeriod, "start" | "end" | "years">, parts: Part[]): DashaPeriod[] {
  return splitMs(Date.parse(parent.start), Date.parse(parent.end), parent.years, parts)
}

type Part = { lord: string; planet?: PlanetId; weight: number }

function splitMs(startMs: number, endMs: number, years: number, parts: Part[]): DashaPeriod[] {
  const spanMs = endMs - startMs
  const total = parts.reduce((s, p) => s + p.weight, 0)
  const out: DashaPeriod[] = []
  let acc = 0
  for (const p of parts) {
    const a = startMs + (spanMs * acc) / total
    acc += p.weight
    const b = startMs + (spanMs * acc) / total
    // Same key order as stored charts: lord, planet (when present), start, end, years.
    out.push(
      p.planet
        ? { lord: p.lord, planet: p.planet, start: iso(a), end: iso(b), years: (years * p.weight) / total }
        : { lord: p.lord, start: iso(a), end: iso(b), years: (years * p.weight) / total },
    )
  }
  return out
}

// ---------------------------------------------------------------- Vimshottari

/** Names of the Vimshottari levels, from 1 (mahadasha) to 5 (prana). */
export const VIMSHOTTARI_LEVELS = ["Mahadasha", "Antardasha", "Pratyantardasha", "Sookshma", "Prana"] as const
export const VIMSHOTTARI_MAX_DEPTH = VIMSHOTTARI_LEVELS.length

/**
 * The nine sub-periods of a Vimshottari period: starting with the period's own lord and
 * following the Vimshottari order, each proportional to its lord's years out of 120.
 */
export function vimshottariChildren(period: Pick<DashaPeriod, "lord" | "start" | "end" | "years">): DashaPeriod[] {
  const startIdx = VIMSHOTTARI_ORDER.indexOf(period.lord as PlanetId)
  if (startIdx < 0) throw new Error(`Not a Vimshottari lord: ${period.lord}`)
  const parts = Array.from({ length: 9 }, (_, i) => {
    const lord = VIMSHOTTARI_ORDER[(startIdx + i) % 9]
    return { lord, planet: lord, weight: VIMSHOTTARI_YEARS[lord] }
  })
  return splitPeriod(period, parts)
}

function withVimshottariDepth(p: DashaPeriod, depth: number): DashaPeriod {
  if (depth <= 1) return p
  const sub = p.sub?.length ? p.sub : vimshottariChildren(p)
  return { ...p, sub: sub.map((c) => withVimshottariDepth(c, depth - 1)) }
}

/**
 * Vimshottari dasha from the Moon's sidereal longitude.
 * Returns the full 120-year cycle beginning with the birth mahadasha (its `start` is the
 * theoretical start before birth). `depth` 2 (the default, used in stored charts)
 * includes antardashas; deeper levels can be derived later with
 * {@link vimshottariChildren} or {@link expandVimshottari} to keep payloads small.
 */
export function vimshottariDasha(
  moonLon: number,
  birth: Date,
  depth = 2,
  yearDays = DASHA_YEAR_DAYS,
): { balanceYears: number; periods: DashaPeriod[] } {
  const { nakshatraIndex, elapsed } = moonNakshatraBalance(moonLon)
  const firstLord = VIMSHOTTARI_ORDER[nakshatraIndex % 9]
  const firstYears = VIMSHOTTARI_YEARS[firstLord]
  const balanceYears = firstYears * (1 - elapsed)
  const cycleStart = addYears(birth.getTime(), -firstYears * elapsed, yearDays)
  const cycle: DashaPeriod = { lord: firstLord, start: iso(cycleStart), end: iso(addYears(cycleStart, 120, yearDays)), years: 120 }
  // The 120-year cycle split by the Vimshottari proportions gives the mahadashas.
  const periods = vimshottariChildren(cycle).map((md) => withVimshottariDepth(md, depth))
  return { balanceYears, periods }
}

/** Copy of Vimshottari periods with every branch filled in down to `depth` levels (max 5). */
export function expandVimshottari(periods: DashaPeriod[], depth: number): DashaPeriod[] {
  const d = Math.min(Math.max(1, Math.floor(depth)), VIMSHOTTARI_MAX_DEPTH)
  return periods.map((p) => withVimshottariDepth(p, d))
}

/** Copy of Vimshottari mahadashas with pratyantardashas filled in under every antardasha. */
export function withPratyantardashas(periods: DashaPeriod[]): DashaPeriod[] {
  return expandVimshottari(periods, 3)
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

/** The eight sub-periods of a Yogini period, from its own yogini onward, proportional to their years. */
export function yoginiChildren(period: Pick<DashaPeriod, "lord" | "start" | "end" | "years">): DashaPeriod[] {
  const startIdx = YOGINIS.findIndex((y) => y.name === period.lord)
  if (startIdx < 0) throw new Error(`Not a yogini: ${period.lord}`)
  return splitMs(Date.parse(period.start), Date.parse(period.end), period.years, yoginiParts(startIdx))
}

function yoginiParts(startIdx: number): Part[] {
  return Array.from({ length: 8 }, (_, i) => {
    const y = YOGINIS[(startIdx + i) % 8]
    return { lord: y.name, planet: y.planet, weight: y.years }
  })
}

/** Yogini dasha: starting yogini = (janma nakshatra number + 3) mod 8. Covers ~120 years. */
export function yoginiDasha(moonLon: number, birth: Date, yearDays = DASHA_YEAR_DAYS): { balanceYears: number; periods: DashaPeriod[] } {
  const { nakshatraIndex, elapsed } = moonNakshatraBalance(moonLon)
  const startIdx = (nakshatraIndex + 1 + 3 - 1) % 8 // 1-based nakshatra +3, remainder 1 → Mangala
  const first = YOGINIS[startIdx]
  const balanceYears = first.years * (1 - elapsed)
  let cursor = addYears(birth.getTime(), -first.years * elapsed, yearDays)
  const endLimit = addYears(birth.getTime(), 120, yearDays)
  const periods: DashaPeriod[] = []
  let i = 0
  while (cursor < endLimit) {
    const y = YOGINIS[(startIdx + i) % 8]
    const end = addYears(cursor, y.years, yearDays)
    const md: DashaPeriod = { lord: y.name, planet: y.planet, start: iso(cursor), end: iso(end), years: y.years }
    md.sub = splitMs(cursor, end, y.years, yoginiParts((startIdx + i) % 8))
    periods.push(md)
    cursor = end
    i++
  }
  return { balanceYears, periods }
}

// ---------------------------------------------------------------- Chara (Jaimini, K.N. Rao method)

/**
 * Signs counted zodiacally ("direct") when counting a sign's years: Aries, Taurus,
 * Gemini, Libra, Scorpio, Sagittarius. The others count in reverse.
 */
const SAVYA_SIGNS = new Set([0, 1, 2, 6, 7, 8])

/**
 * K.N. Rao's direction of a sign as a sequence starter: direct when the 9th sign from it
 * is one of {@link SAVYA_SIGNS} (so Aries, Leo, Virgo, Libra, Aquarius, Pisces are direct).
 * Used for the mahadasha order (from the Lagna) and for each mahadasha's antardashas.
 */
export function charaSequenceForward(sign: number): boolean {
  return SAVYA_SIGNS.has((sign + 8) % 12)
}

export interface CharaInput {
  ascSign: number
  /** Sign index occupied by each planet. */
  planetSigns: Record<PlanetId, number>
  /** Longitude within sign; decides between the two lords of Scorpio or Aquarius. */
  planetDegrees: Record<PlanetId, number>
  /** Not used by K.N. Rao's method (he applies no exaltation or debilitation adjustment). */
  exalted?: Record<PlanetId, boolean>
}

function countSigns(from: number, to: number, forward: boolean): number {
  return forward ? ((to - from + 12) % 12) + 1 : ((from - to + 12) % 12) + 1
}

function hasCompany(input: CharaInput, planet: PlanetId): boolean {
  const sign = input.planetSigns[planet]
  return (Object.keys(input.planetSigns) as PlanetId[]).some((p) => p !== planet && input.planetSigns[p] === sign)
}

/**
 * Sign of the lord used for a Chara dasha length. Scorpio (Mars, Ketu) and Aquarius
 * (Saturn, Rahu), per K.N. Rao: one lord in the sign → count to the other; both in it →
 * 12 years; both outside → a lord with company beats one alone, otherwise the higher
 * longitude within its sign.
 */
function charaLordSign(sign: number, input: CharaInput): number | "both-own" {
  const pair: [PlanetId, PlanetId] | null = sign === 7 ? ["Mars", "Ketu"] : sign === 10 ? ["Saturn", "Rahu"] : null
  if (!pair) return input.planetSigns[SIGNS[sign].lord]
  const [a, b] = pair
  const aIn = input.planetSigns[a] === sign
  const bIn = input.planetSigns[b] === sign
  if (aIn && bIn) return "both-own"
  if (aIn) return input.planetSigns[b]
  if (bIn) return input.planetSigns[a]
  const ca = hasCompany(input, a)
  const cb = hasCompany(input, b)
  if (ca !== cb) return ca ? input.planetSigns[a] : input.planetSigns[b]
  return input.planetDegrees[a] >= input.planetDegrees[b] ? input.planetSigns[a] : input.planetSigns[b]
}

/**
 * Chara dasha years of a sign (K.N. Rao): count from the sign to its lord (zodiacally for
 * Aries, Taurus, Gemini, Libra, Scorpio, Sagittarius, otherwise in reverse), minus one;
 * 12 when the lord is in the sign. No adjustment for an exalted or debilitated lord.
 */
export function charaDashaYears(sign: number, input: CharaInput): number {
  const lordSign = charaLordSign(sign, input)
  if (lordSign === "both-own") return 12
  const n = countSigns(sign, lordSign, SAVYA_SIGNS.has(sign)) - 1
  return n === 0 ? 12 : n
}

/**
 * The twelve antardashas of a Chara mahadasha (K.N. Rao): equal parts, starting from the
 * sign next to the mahadasha sign in that sign's own direction
 * ({@link charaSequenceForward}) and ending with the mahadasha sign itself.
 */
export function charaChildren(period: Pick<DashaPeriod, "lord" | "start" | "end" | "years">): DashaPeriod[] {
  const sign = SIGNS.findIndex((s) => s.name === period.lord)
  if (sign < 0) throw new Error(`Not a sign: ${period.lord}`)
  return splitMs(Date.parse(period.start), Date.parse(period.end), period.years, charaParts(sign))
}

function charaParts(sign: number): Part[] {
  const forward = charaSequenceForward(sign)
  return Array.from({ length: 12 }, (_, i) => {
    const k = i + 1
    const s = forward ? (sign + k) % 12 : (sign - k + 12) % 12
    return { lord: SIGNS[s].name, weight: 1 }
  })
}

/**
 * Chara dasha (K.N. Rao): starts at birth from the Lagna; order direct or reverse by the
 * 9th sign from the Lagna; later cycles repeat the first cycle's years; covers 120 years.
 */
export function charaDasha(input: CharaInput, birth: Date, yearDays = DASHA_YEAR_DAYS): { direction: "forward" | "reverse"; periods: DashaPeriod[] } {
  const forward = charaSequenceForward(input.ascSign)
  const order = Array.from({ length: 12 }, (_, i) => (forward ? (input.ascSign + i) % 12 : (input.ascSign - i + 12) % 12))
  const years = order.map((s) => charaDashaYears(s, input))
  const periods: DashaPeriod[] = []
  let cursor = birth.getTime()
  const endLimit = addYears(birth.getTime(), 120, yearDays)
  // Every sign has 1–12 years, so a cycle lasts at least 12 years and this loop ends.
  for (let i = 0; cursor < endLimit; i++) {
    const sign = order[i % 12]
    const y = years[i % 12]
    const end = addYears(cursor, y, yearDays)
    const md: DashaPeriod = { lord: SIGNS[sign].name, start: iso(cursor), end: iso(end), years: y }
    md.sub = splitMs(cursor, end, y, charaParts(sign))
    periods.push(md)
    cursor = end
  }
  return { direction: forward ? "forward" : "reverse", periods }
}

/** Find the active period chain (maha → antar → pratyantar …) at a given instant. */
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
