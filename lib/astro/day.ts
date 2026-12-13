/**
 * The Panchang of a day at a place: everything that changes between one sunrise and the next.
 *
 * The weekday tables below were checked against the times Drik Panchang prints for New Delhi,
 * 13–19 December 2026 (one full week; see __tests__/day.test.ts). Websites disagree on Yamaganda
 * and Dur Muhurtam; these follow that almanac.
 */
import { karanaName, NAKSHATRAS, NAKSHATRA_SPAN, SIGNS, tithiName, WEEKDAY_LORDS, WEEKDAY_NAMES, YOGA_NAMES, type SevenPlanet } from "./constants"
import { ascendantAt, moonEvents, panchangSpan, panchangValue, sunEvents, type PanchangQuantity } from "./ephemeris"
import { ChartInputError } from "./errors"
import { norm360 } from "./math"
import { parseIsoDate, utcToZoned, zonedTimeToUtc } from "./time"
import type { AyanamsaId } from "./ayanamsa"
import type { BirthPlace } from "./types"

/** A stretch of time. Limbs may begin before the day's sunrise or end after the next one. */
export interface Span {
  name: string
  start: string
  end: string
}
export interface IndexedSpan extends Span {
  /** 0-based. */
  index: number
}
export type Choghadiya = "Amrit" | "Shubh" | "Labh" | "Char" | "Udveg" | "Kaal" | "Rog"
export type PanchakaKind = "Mrityu" | "Agni" | "Raja" | "Chora" | "Roga"

export interface DayPanchang {
  date: string
  place: BirthPlace
  ayanamsa: AyanamsaId
  /** 0 = Sunday. */
  weekday: number
  vara: string
  varaLord: SevenPlanet
  sunrise: string
  sunset: string
  nextSunrise: string
  moonrise: string | null
  moonset: string | null
  tithi: (IndexedSpan & { paksha: "Shukla" | "Krishna" })[]
  nakshatra: IndexedSpan[]
  yoga: IndexedSpan[]
  karana: IndexedSpan[]
  /** Signs rising, and the signs the Moon is in. */
  lagna: IndexedSpan[]
  moonSign: IndexedSpan[]
  rahuKalam: Span
  yamaganda: Span
  gulikaKalam: Span
  durMuhurtam: Span[]
  /** Null on Wednesday, when it is not used. */
  abhijit: Span | null
  choghadiya: (Span & { name: Choghadiya; night: boolean })[]
  hora: (Span & { name: SevenPlanet; night: boolean })[]
  /** Null `kind` = free of Panchaka dosha (Panchaka Rahita). */
  panchaka: (Span & { kind: PanchakaKind | null })[]
}

/** Which eighth of daylight (1–8), Sunday first. */
const RAHU = [8, 2, 7, 5, 6, 4, 3]
const YAMAGANDA = [5, 4, 3, 2, 1, 7, 6]
const GULIKA = [7, 6, 5, 4, 3, 2, 1]
/** Which fifteenths of daylight (1–15), Sunday first. Tuesday also has the 7th fifteenth of the night. */
const DUR_DAY = [[14], [9, 12], [4], [8], [6, 12], [4, 9], [1, 2]]
const DUR_NIGHT = [[], [], [7], [], [], [], []]

const CHOGHADIYA_DAY: Choghadiya[] = ["Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog"]
const CHOGHADIYA_NIGHT: Choghadiya[] = ["Shubh", "Amrit", "Char", "Rog", "Kaal", "Labh", "Udveg"]
const HORA: SevenPlanet[] = ["Sun", "Venus", "Mercury", "Moon", "Saturn", "Jupiter", "Mars"]

/** Remainder of (tithi 1–30 + weekday, Sunday 1 + nakshatra 1–27 + lagna, Aries 1) ÷ 9. */
const PANCHAKA: Record<number, PanchakaKind> = { 1: "Mrityu", 2: "Agni", 4: "Raja", 6: "Chora", 8: "Roga" }

const iso = (ms: number) => new Date(ms).toISOString()

/** Signs in turn over [from, to], for any point whose sign can be asked at an instant. */
function signSpans(signAt: (ms: number) => number, from: number, to: number, stepMs: number): IndexedSpan[] {
  const out: IndexedSpan[] = []
  let sign = signAt(from)
  let start = from
  const push = (end: number) => out.push({ index: sign, name: SIGNS[sign].name, start: iso(start), end: iso(end) })
  for (let t = from; t < to; t += stepMs) {
    const next = Math.min(t + stepMs, to)
    const entered = signAt(next)
    if (entered === sign) continue
    let [a, b] = [t, next]
    while (b - a > 500) {
      const mid = (a + b) / 2
      if (signAt(mid) === sign) a = mid
      else b = mid
    }
    push(b)
    sign = entered
    start = b
  }
  push(to)
  return out
}

export function computeDay(date: string, place: BirthPlace, ayanamsa: AyanamsaId = "lahiri"): DayPanchang {
  const day = parseIsoDate(date)
  if (!day) throw new ChartInputError("Date must be YYYY-MM-DD")
  const { latitude, longitude, timezone } = place
  const noon = zonedTimeToUtc({ ...day, hour: 12, minute: 0 }, timezone).utc
  const sun = sunEvents(noon, latitude, longitude)
  const [rise, set, next] = [sun.sunrise, sun.sunset, sun.nextSunrise].map((d) => d?.getTime() ?? NaN)
  // NaN fails every comparison, so a missing sunrise or sunset ends here too.
  const ok = rise < set && set < next && next - rise < 1.25 * 86400000 && utcToZoned(new Date(rise), timezone).day === day.day
  if (!ok) throw new ChartInputError("The Sun doesn't rise and set normally at this place on that date, so a Panchang can't be made.")

  const weekday = new Date(Date.UTC(day.year, day.month - 1, day.day)).getUTCDay()

  const limbs = (q: PanchangQuantity, width: number, name: (index: number) => string): IndexedSpan[] => {
    const count = Math.round(360 / width)
    const out: IndexedSpan[] = []
    let index = Math.floor(panchangValue(q, new Date(rise), ayanamsa) / width) % count
    let at = new Date(rise)
    for (;;) {
      const span = panchangSpan(q, width, index, at, ayanamsa)
      out.push({ index, name: name(index), start: iso(span.start.getTime()), end: iso(span.end.getTime()) })
      if (span.end.getTime() >= next) return out
      index = (index + 1) % count
      at = span.end
    }
  }
  const tithi = limbs("elongation", 12, (i) => tithiName(i).name).map((t) => ({ ...t, paksha: tithiName(t.index).paksha }))
  const nakshatra = limbs("moon", NAKSHATRA_SPAN, (i) => NAKSHATRAS[i].name)
  const lagna = signSpans((ms) => Math.floor(ascendantAt(new Date(ms), latitude, longitude, ayanamsa) / 30) % 12, rise, next, 4 * 60000)

  /** Part `n` (from 1) of `of` equal parts of the day or the night. */
  const part = <N extends string>(name: N, n: number, of: number, night = false) => {
    const [from, to] = night ? [set, next] : [rise, set]
    const size = (to - from) / of
    return { name, start: iso(from + (n - 1) * size), end: iso(from + n * size) }
  }
  const both = <T,>(n: number, make: (i: number, night: boolean) => T) => [false, true].flatMap((night) => Array.from({ length: n }, (_, i) => make(i, night)))

  // A new Panchaka starts whenever the lagna, tithi or nakshatra changes; the weekday runs sunrise to sunrise.
  const cuts = [...lagna, ...tithi, ...nakshatra].map((s) => Date.parse(s.end)).filter((t) => t > rise && t < next)
  const edges = [...new Set([rise, ...cuts, next])].sort((a, b) => a - b)
  const at = (list: IndexedSpan[], ms: number) => list.find((s) => Date.parse(s.end) > ms)!.index + 1
  const panchaka: DayPanchang["panchaka"] = []
  edges.slice(0, -1).forEach((from, i) => {
    const kind = PANCHAKA[(at(tithi, from) + weekday + 1 + at(nakshatra, from) + at(lagna, from)) % 9] ?? null
    const last = panchaka.at(-1)
    if (last && last.kind === kind) last.end = iso(edges[i + 1])
    else panchaka.push({ name: kind ? `${kind} Panchaka` : "Panchaka Rahita", kind, start: iso(from), end: iso(edges[i + 1]) })
  })

  const moon = moonEvents(new Date(rise), new Date(next), latitude, longitude)
  return {
    date,
    place,
    ayanamsa,
    weekday,
    vara: WEEKDAY_NAMES[weekday],
    varaLord: WEEKDAY_LORDS[weekday],
    sunrise: iso(rise),
    sunset: iso(set),
    nextSunrise: iso(next),
    moonrise: moon.moonrise?.toISOString() ?? null,
    moonset: moon.moonset?.toISOString() ?? null,
    tithi,
    nakshatra,
    yoga: limbs("sunPlusMoon", NAKSHATRA_SPAN, (i) => YOGA_NAMES[i]),
    karana: limbs("elongation", 6, karanaName),
    lagna,
    moonSign: signSpans((ms) => Math.floor(norm360(panchangValue("moon", new Date(ms), ayanamsa)) / 30) % 12, rise, next, 3600000),
    rahuKalam: part("Rahu Kalam", RAHU[weekday], 8),
    yamaganda: part("Yamaganda", YAMAGANDA[weekday], 8),
    gulikaKalam: part("Gulika Kalam", GULIKA[weekday], 8),
    durMuhurtam: [...DUR_DAY[weekday].map((n) => part("Dur Muhurtam", n, 15)), ...DUR_NIGHT[weekday].map((n) => part("Dur Muhurtam", n, 15, true))],
    abhijit: weekday === 3 ? null : part("Abhijit", 8, 15),
    choghadiya: both(8, (i, night) => ({ ...part((night ? CHOGHADIYA_NIGHT : CHOGHADIYA_DAY)[(weekday * (night ? 2 : 3) + i) % 7], i + 1, 8, night), night })),
    hora: both(12, (i, night) => ({ ...part(HORA[(HORA.indexOf(WEEKDAY_LORDS[weekday]) + i + (night ? 12 : 0)) % 7], i + 1, 12, night), night })),
    panchaka,
  }
}
