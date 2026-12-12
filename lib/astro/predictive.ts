/**
 * Time-based techniques: transits (gochara) and Tajika annual charts (varshaphala).
 */
import { ashtakavargaSigns, computeAshtakavarga, computePrastaraka, kakshya, type Contributor } from "./ashtakavarga"
import { chandrabala, tarabala, type Chandrabala, type Tarabala } from "./traditional"
import type { AyanamsaId } from "./ayanamsa"
import { computeBirthChart, pointPosition } from "./chart"
import { PLANET_IDS, SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, type PlanetId } from "./constants"
import { DASHA_YEAR_DAYS, type DashaPeriod } from "./dasha"
import { findSignIngresses, findSunLongitude, makeContext, planetPosition, siderealLongitude, type NodeType, type SunriseMode } from "./ephemeris"
import { houseFrom } from "./math"
import { utcToZoned } from "./time"
import type { BirthChart, PointPosition } from "./types"

/**
 * Gochara vedha, houses counted from the natal Moon: [favourable house, house that obstructs it].
 * Sources: Pulippani (as published) and Gochara Phaladeepika ch. 22, which agree; Rahu and
 * Ketu follow Saturn/Mars (Pulippani). Vipareeta vedha is not implemented.
 */
export const VEDHA: Readonly<Record<PlanetId, readonly (readonly [number, number])[]>> = {
  Sun: [[3, 9], [6, 12], [10, 4], [11, 5]],
  Moon: [[1, 5], [3, 9], [6, 12], [7, 2], [10, 4], [11, 8]],
  Mars: [[3, 12], [6, 9], [11, 5]],
  Mercury: [[2, 5], [4, 3], [6, 9], [8, 1], [10, 8], [11, 12]],
  Jupiter: [[2, 12], [5, 4], [7, 3], [9, 10], [11, 8]],
  Venus: [[1, 8], [2, 7], [3, 1], [4, 10], [5, 9], [8, 5], [9, 11], [11, 3], [12, 6]],
  Saturn: [[3, 12], [6, 9], [11, 5]],
  Rahu: [[3, 12], [6, 9], [11, 5]],
  Ketu: [[3, 12], [6, 9], [11, 5]],
}

/** Pairs with no vedha (obstructed planet ← planet that cannot obstruct it). */
const NO_VEDHA: Readonly<Partial<Record<PlanetId, readonly PlanetId[]>>> = {
  Sun: ["Saturn"],
  Saturn: ["Sun"],
  Moon: ["Mercury"],
  Mercury: ["Moon"],
  Venus: ["Sun"],
}

export interface TransitVedha {
  /** The house from the natal Moon is a favourable one for this planet. */
  favourable: boolean
  /** The house that obstructs it (null when the house is not favourable). */
  vedhaHouse: number | null
  /** Transiting planets in the vedha house, after the exceptions (Sun/Saturn, Moon/Mercury, Sun on Venus). */
  obstructedBy: PlanetId[]
}

/** Vedha for each transiting planet, given every planet's house from the natal Moon. */
export function gocharaVedha(houseFromMoon: Readonly<Record<PlanetId, number>>): Record<PlanetId, TransitVedha> {
  const out = {} as Record<PlanetId, TransitVedha>
  for (const id of PLANET_IDS) {
    const pair = VEDHA[id].find(([fav]) => fav === houseFromMoon[id])
    if (!pair) {
      out[id] = { favourable: false, vedhaHouse: null, obstructedBy: [] }
      continue
    }
    const exempt = NO_VEDHA[id] ?? []
    const obstructedBy = PLANET_IDS.filter((o) => o !== id && houseFromMoon[o] === pair[1] && !exempt.includes(o))
    out[id] = { favourable: true, vedhaHouse: pair[1], obstructedBy }
  }
  return out
}

/** How far ahead to look for a planet's next sign change, days: longer than its longest stay in one sign. */
const INGRESS_SEARCH_DAYS: Record<PlanetId, number> = {
  Sun: 35,
  Moon: 4,
  Mercury: 140,
  Venus: 200,
  Mars: 260,
  Jupiter: 520,
  Saturn: 1300,
  Rahu: 700,
  Ketu: 700,
}

export interface TransitIngress {
  at: string
  /** Sign entered (0 = Aries). */
  sign: number
  direct: boolean
}

export interface TransitPlanet extends PointPosition {
  id: PlanetId
  retrograde: boolean
  houseFromLagna: number
  houseFromMoon: number
  /** Bindus in the transit sign from the planet's own natal BAV (seven planets only). */
  bav?: number
  /** Natal Sarvashtakavarga of the transit sign. */
  sav?: number
  /** Kakshya the planet is in, its lord, and whether that lord gave a bindu here in the planet's BAV (seven planets only). */
  kakshya?: { index: number; lord: Contributor; bindu: boolean }
  vedha?: TransitVedha
  /** Next sign change after `at` (exact), or null if none within the search window. */
  nextIngress?: TransitIngress | null
}

export interface SadeSatiPeriod {
  start: string
  end: string
  /** The stretch began before the search window: `start` is the window edge, not an ingress. */
  clippedStart: boolean
  /** The stretch continues after the search window: `end` is the window edge, not an ingress. */
  clippedEnd: boolean
  /** Continuous stretch with Saturn in the 12th, 1st or 2nd sign from the natal Moon; phases in time order. */
  phases: { phase: "rising" | "peak" | "setting"; start: string; end: string }[]
}

export interface TransitReport {
  at: string
  planets: TransitPlanet[]
  sadeSati: { active: boolean; phase: "rising" | "peak" | "setting" | null }
  kantakaShani: boolean
  ashtamaShani: boolean
  /**
   * Sade Sati stretches overlapping [at − 10 years, at + 30 years], from exact Saturn ingresses.
   * A retrograde exit and re-entry splits a stretch; stretches cut by the window are clipped.
   */
  sadeSatiPeriods?: SadeSatiPeriod[]
  /** Day quality for the person from the transiting Moon (engine 1.7.0+). */
  tarabala?: Tarabala
  /** Transiting Moon from the natal Moon; `obstructedBy` filled only with details. */
  chandrabala?: Chandrabala
}

const YEAR_MS = 365.25 * 86400000
const PHASE_BY_HOUSE: Record<number, "rising" | "peak" | "setting"> = { 12: "rising", 1: "peak", 2: "setting" }

/** Sade Sati stretches in [start, end] from Saturn's exact sign changes. */
export function sadeSatiPeriods(natalMoonSign: number, start: Date, end: Date, ayanamsaId: AyanamsaId): SadeSatiPeriod[] {
  const ingresses = findSignIngresses("Saturn", start, end, ayanamsaId)
  // Saturn's sign over time: piecewise constant between ingresses.
  const pieces: { sign: number; start: number; end: number }[] = []
  let sign = Math.floor(siderealLongitude(start, "Saturn", ayanamsaId) / 30)
  let from = start.getTime()
  for (const e of ingresses) {
    pieces.push({ sign, start: from, end: e.at.getTime() })
    sign = e.sign
    from = e.at.getTime()
  }
  pieces.push({ sign, start: from, end: end.getTime() })
  const out: SadeSatiPeriod[] = []
  let current: SadeSatiPeriod | null = null
  for (const p of pieces) {
    const phase = PHASE_BY_HOUSE[houseFrom(natalMoonSign, p.sign)]
    if (!phase || p.end <= p.start) {
      current = null
      continue
    }
    const s = new Date(p.start).toISOString()
    const e = new Date(p.end).toISOString()
    if (!current) {
      current = { start: s, end: e, clippedStart: p.start === start.getTime(), clippedEnd: false, phases: [] }
      out.push(current)
    }
    current.end = e
    current.clippedEnd = p.end === end.getTime()
    current.phases.push({ phase, start: s, end: e })
  }
  return out
}

export function computeTransits(
  natal: Pick<BirthChart, "ascendant" | "planets" | "meta">,
  at: Date = new Date(),
  options: { details?: boolean } = {},
): TransitReport {
  const ctx = makeContext(at, natal.meta.ayanamsa)
  const natalMoonSign = natal.planets.find((p) => p.id === "Moon")!.sign
  const planets: TransitPlanet[] = PLANET_IDS.map((id) => {
    const r = planetPosition(ctx, id, natal.meta.nodeType)
    const pos = pointPosition(r.lon)
    return {
      ...pos,
      id,
      retrograde: r.speed < 0,
      houseFromLagna: houseFrom(natal.ascendant.sign, pos.sign),
      houseFromMoon: houseFrom(natalMoonSign, pos.sign),
    }
  })
  const saturnFromMoon = planets.find((p) => p.id === "Saturn")!.houseFromMoon
  const phase = saturnFromMoon === 12 ? "rising" : saturnFromMoon === 1 ? "peak" : saturnFromMoon === 2 ? "setting" : null
  const natalMoon = natal.planets.find((p) => p.id === "Moon")!
  const transitMoon = planets.find((p) => p.id === "Moon")!
  const report: TransitReport = {
    at: at.toISOString(),
    planets,
    tarabala: tarabala(natalMoon.nakshatraIndex, transitMoon.nakshatraIndex),
    chandrabala: chandrabala(natalMoonSign, transitMoon.sign),
    sadeSati: { active: phase !== null, phase },
    kantakaShani: saturnFromMoon === 4,
    ashtamaShani: saturnFromMoon === 8,
  }
  if (options.details === false) return report

  const signs = ashtakavargaSigns(natal.ascendant.sign, natal.planets)
  const av = computeAshtakavarga(signs)
  const prastaraka = computePrastaraka(signs)
  const vedha = gocharaVedha(Object.fromEntries(planets.map((p) => [p.id, p.houseFromMoon])) as Record<PlanetId, number>)
  let rahuNext: TransitIngress | null | undefined
  for (const p of planets) {
    p.sav = av.sav[p.sign]
    if (p.id !== "Rahu" && p.id !== "Ketu") {
      const k = kakshya(p.longitude)
      p.bav = av.bav[p.id][p.sign]
      p.kakshya = { ...k, bindu: prastaraka[p.id][k.lord][p.sign] === 1 }
    }
    p.vedha = vedha[p.id]
    if (p.id === "Ketu") {
      // Ketu is always opposite Rahu: same instants, opposite sign.
      p.nextIngress = rahuNext ? { ...rahuNext, sign: (rahuNext.sign + 6) % 12 } : rahuNext
      continue
    }
    const until = new Date(at.getTime() + INGRESS_SEARCH_DAYS[p.id] * 86400000)
    const next = findSignIngresses(p.id, at, until, natal.meta.ayanamsa, natal.meta.nodeType).find((e) => e.at.getTime() > at.getTime())
    p.nextIngress = next ? { at: next.at.toISOString(), sign: next.sign, direct: next.direct } : null
    if (p.id === "Rahu") rahuNext = p.nextIngress
  }
  report.chandrabala = chandrabala(natalMoonSign, transitMoon.sign, vedha.Moon.obstructedBy)
  report.sadeSatiPeriods = sadeSatiPeriods(natalMoonSign, new Date(at.getTime() - 10 * YEAR_MS), new Date(at.getTime() + 30 * YEAR_MS), natal.meta.ayanamsa)
  return report
}

export interface Varshaphala {
  year: number
  age: number
  /** Varsha pravesh: the solar return instant (UTC ISO). */
  pravesh: string
  /** Local wall-clock time of the solar return at the chart location. */
  praveshLocal: string
  chart: BirthChart
  muntha: { sign: number; signName: string; lord: string; house: number }
  muddaDasha: DashaPeriod[]
}

/**
 * Tajika annual chart for the given Gregorian year: the moment the sidereal Sun
 * returns to its natal longitude, cast for the birth place (or `place` if given).
 */
export function computeVarshaphala(
  natal: BirthChart,
  year: number,
  options: { ayanamsa?: AyanamsaId; nodeType?: NodeType; sunrise?: SunriseMode; place?: BirthChart["input"]["place"] } = {},
): Varshaphala {
  const birthUtc = new Date(natal.meta.utc)
  const birthYear = Number(natal.input.date.slice(0, 4))
  const age = year - birthYear
  if (age < 0 || age > 150) throw new RangeError("Year must be within the native's lifetime.")
  const natalSun = natal.planets.find((p) => p.id === "Sun")!.longitude
  const approx = new Date(birthUtc)
  approx.setUTCFullYear(year)
  const pravesh = findSunLongitude(natalSun, approx, natal.meta.ayanamsa)
  const place = options.place ?? natal.input.place
  const local = utcToZoned(pravesh, place.timezone)
  const pad = (n: number) => String(n).padStart(2, "0")
  const chart = computeBirthChart(
    {
      ...natal.input,
      name: `${natal.input.name} — Varsha ${year}`,
      place,
      date: `${local.year}-${pad(local.month)}-${pad(local.day)}`,
      time: `${pad(local.hour)}:${pad(local.minute)}:${pad(local.second ?? 0)}`,
      utcOffsetMinutes: local.offsetMinutes,
    },
    {
      ayanamsa: options.ayanamsa ?? natal.meta.ayanamsa,
      nodeType: options.nodeType ?? natal.meta.nodeType,
      sunrise: options.sunrise ?? natal.meta.sunrise,
    },
  )
  const munthaSign = (natal.ascendant.sign + age) % 12

  // Mudda dasha: Vimshottari compressed into one year. First lord: (janma nakshatra no. + age − 2) mod 9 counted from Ketu.
  const nakNo = natal.panchang.nakshatra.index
  const first = (((nakNo + age - 2) % 9) + 9) % 9
  const yearMs = DASHA_YEAR_DAYS * 86400000
  let cursor = pravesh.getTime()
  const muddaDasha: DashaPeriod[] = []
  for (let i = 0; i < 9; i++) {
    const lord = VIMSHOTTARI_ORDER[(first + 8 + i) % 9] // remainder 1 → Ketu
    const len = (VIMSHOTTARI_YEARS[lord] / 120) * yearMs
    muddaDasha.push({
      lord,
      planet: lord,
      start: new Date(cursor).toISOString(),
      end: new Date(cursor + len).toISOString(),
      years: VIMSHOTTARI_YEARS[lord] / 120,
    })
    cursor += len
  }

  return {
    year,
    age,
    pravesh: pravesh.toISOString(),
    praveshLocal: `${local.year}-${pad(local.month)}-${pad(local.day)} ${pad(local.hour)}:${pad(local.minute)}:${pad(local.second ?? 0)}`,
    chart,
    muntha: {
      sign: munthaSign,
      signName: SIGNS[munthaSign].name,
      lord: SIGNS[munthaSign].lord,
      house: houseFrom(chart.ascendant.sign, munthaSign),
    },
    muddaDasha,
  }
}
