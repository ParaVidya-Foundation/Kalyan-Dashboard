/**
 * Birth time rectification: which times in the uncertain stretch fit the dated events of a life best, by each chosen
 * method on its own, and how much that means. Deterministic: the same request always gives the same answer.
 *
 * 1. The stretch is scanned and cut wherever something the methods use changes (ascendant, divisional ascendants,
 *    cusps, sub-lords, the Dasha running at an event). Within a piece every time gives the same answer.
 * 2. For each piece each method asks a fixed list of yes/no questions about each event's date. The share fulfilled is
 *    compared with the share the same chart fulfils on ordinary dates of the same years of life: a chart in which
 *    everything is connected with everything gains nothing.
 * 3. The scan is repeated without each event, without each area of life and at both ends of every approximate date.
 *    Times that never lead are dropped; the others are the windows.
 * 4. The same search is made with sets of random dates. If those fit as well as the real ones, the answer is
 *    "inconclusive", whatever the scores are.
 *
 * Rules, choices and sources: rules.ts and docs/birth-time-rectification.md.
 */
import { AYANAMSAS, meanAyanamsa } from "../ayanamsa"
import { birthInstant, birthWarnings, ChartInputError } from "../chart"
import { NAKSHATRA_SPAN, PLANET_IDS, SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, WEEKDAY_LORDS, type PlanetId } from "../constants"
import { DASHA_YEARS } from "../dasha"
import { angles, makeContext, siderealLongitude, sunEvents } from "../ephemeris"
import { angleDiff, houseFrom, norm360 } from "../math"
import { resolveChartOptions, type ResolvedChartOptions } from "../options"
import { tzOffsetMinutes, utcToZoned } from "../time"
import type { BirthInput } from "../types"
import { vargaSign, type VargaDivision } from "../varga"
import { ENGINE_VERSION } from "../version"
import { charaAt, charaKarakas, charaYears, signAspects, type CharaYears } from "./jaimini"
import { houseOfCusps, lordsOf, placidusCusps } from "./kp"
import { METHOD_IDS, PRECISIONS, ruleOf, RULES_VERSION, SETTINGS, type EventKind, type Karaka, type MethodId } from "./rules"
import type { LifeEvent, RectificationInput } from "./schema"

const DAY = 86400000
const MINUTE = 60000
const NODES = [7, 8]
const SPECIAL: Partial<Record<PlanetId, number[]>> = { Mars: [4, 7, 8], Jupiter: [5, 7, 9], Saturn: [3, 7, 10], Rahu: [], Ketu: [] }
const LORD_INDEX = SIGNS.map((s) => PLANET_IDS.indexOf(s.lord))
const ORDER = VIMSHOTTARI_ORDER.map((p) => PLANET_IDS.indexOf(p))
const YEARS = VIMSHOTTARI_ORDER.map((p) => VIMSHOTTARI_YEARS[p])

// ---------------------------------------------------------------- result
export type TestId = "mahadasha" | "antardasha" | "pratyantardasha" | "varga" | "transit" | "cusp" | "chara-mahadasha" | "chara-antardasha"
/** Why a planet or sign is connected with a house. `with`: it stands together with the lord of that house. */
export type Link = { how: "owns" | "in" | "aspects" | "with" | "signifies"; house: number }
export interface TestResult {
  id: TestId
  /** Share of the tested dates on which it holds: 0 or 1 for an exact date. */
  hit: number
  /** How often it holds on ordinary dates of the same chart. */
  usual: number
  /** Planet, or sign name for Chara Dasha, at the middle of the date's range. */
  lord?: string
  links?: Link[]
}
export interface EventResult {
  /** Place in the request's list of events. */
  event: number
  /** Share fulfilled minus usual share, -1 to 1. */
  score: number
  verdict: "supports" | "neutral" | "conflicts"
  tests: TestResult[]
}
export interface Moment {
  utc: string
  /** Clock time at the birthplace. */
  date: string
  time: string
}
export interface Snapshot extends Moment {
  ascendant: { sign: string; degree: number }
  /** Ascendant sign of each divisional chart shown. */
  vargas: Record<string, string>
  /** Sign, star and sub-lord of the KP ascendant, when KP is used. */
  kp?: { sign: PlanetId; star: PlanetId; sub: PlanetId }
}
export interface TimeWindow {
  start: Moment
  end: Moment
  /** Seconds from start to end. */
  seconds: number
  /** Share of the repeated scans that this window led. */
  stability: number
  /** Best agreement inside it, in percentage points above the usual rate. */
  score: number
  /** Middle of its best stretch. Every time in the stretch fits equally well. */
  best: Snapshot
  events: EventResult[]
}
export type Confidence = "inconclusive" | "weak" | "moderate" | "good"
export type Reason = "few-events" | "few-areas" | "no-difference" | "like-random" | "unstable" | "few-exact" | "wide-window" | "methods-differ"
export interface MethodResult {
  method: MethodId
  /** Events this method has a rule for, by place in the request. */
  used: number[]
  windows: TimeWindow[]
  /** Best score per equal slice of the stretch, for drawing. */
  timeline: number[]
  /** The recorded time, when there is one. Rank: share of the stretch that scores higher. */
  recorded: { score: number; higher: number; events: EventResult[] } | null
  /** How many sets of random dates fitted some time at least as well as the real dates. */
  random: { sets: number; asGood: number }
  scans: number
  confidence: Confidence
  reasons: Reason[]
}
export interface Change {
  what: string
  at: Moment
  /** Minutes from the start of the stretch. */
  minute: number
  to: string
}
export type Notice = { code: "historical-india-time" | "polar-latitude" | "clock-change" | "ambiguous-time" | "missing-time" | "no-kp" | "no-events-for"; message?: string; method?: MethodId }
export interface RectificationResult {
  engine: string
  rules: string
  options: ResolvedChartOptions
  window: { start: Moment; end: Moment; minutes: number }
  recorded: Snapshot | null
  /** Different charts compared. */
  candidates: number
  methods: MethodResult[]
  /** Signs at the start of the stretch, by the same names as in `changes`. */
  starts: Record<string, string>
  changes: Change[]
  /** Pranapada (BPHS 3.71-74) at the leading time: shown for reference, never scored. */
  pranapada: { sign: string; house: number; listed: "yes" | "no" | "disputed" } | null
  /** KP ruling planets at the moment and place given for the judgement. Never scored. */
  ruling: { at: string; planets: PlanetId[] } | null
  notices: Notice[]
}

// ---------------------------------------------------------------- the sky and one candidate
interface Facts {
  ms: number
  lon: number[]
  asc: number
  ascSign: number
  signs: number[]
  /** KP: planet and cusp longitudes, houses, and the houses each planet signifies as bits. */
  kp: { asc: number; subs: number[]; signifies: number[] } | null
  chara: { years: CharaYears; karakas: Record<Karaka, PlanetId>; signs: number[] } | null
  vargas: Map<VargaDivision, { asc: number; signs: number[] }>
}
interface When {
  ms: number
  jupiter: number
  saturn: number
}

function vimshottariAt(moon: number, birth: number, at: number, yearDays: number): [number, number, number] {
  const lon = norm360(moon)
  const star = Math.min(26, Math.floor((lon * 27) / 360))
  let i = star % 9
  let left = YEARS[i] * ((lon - star * NAKSHATRA_SPAN) / NAKSHATRA_SPAN) + (at - birth) / DAY / yearDays
  left %= 120
  const lords: number[] = []
  let length = 120
  for (let level = 0; level < 3; level++) {
    let n = 0
    // Each part is its lord's share of 120 years of the period above it.
    while (n < 8 && left >= (YEARS[i] * length) / 120) {
      left -= (YEARS[i] * length) / 120
      i = (i + 1) % 9
      n++
    }
    lords.push(ORDER[i])
    length = (YEARS[i] * length) / 120
  }
  return lords as [number, number, number]
}

/** The same dates are asked about for every kind of event: work the periods out once per candidate. */
const remembered = <T,>(of: (w: When) => T) => {
  const seen = new Map<number, T>()
  return (w: When): T => {
    let x = seen.get(w.ms)
    if (x === undefined) seen.set(w.ms, (x = of(w)))
    return x
  }
}
const bits = (houses: readonly number[]) => houses.reduce((m, h) => m | (1 << h), 0)

/** Whole-sign connection of a planet with houses counted from `asc`. */
function linksOf(p: number, signs: readonly number[], asc: number, houses: readonly number[]): Link[] {
  const out: Link[] = []
  const at = houseFrom(asc, signs[p])
  for (const house of houses) {
    const sign = (asc + house - 1) % 12
    const lord = LORD_INDEX[sign]
    if (at === house) out.push({ how: "in", house })
    if (lord === p) out.push({ how: "owns", house })
    else if (signs[lord] === signs[p]) out.push({ how: "with", house })
  }
  // Only the main house by aspect, or nearly every planet would be connected with something.
  if ((SPECIAL[PLANET_IDS[p]] ?? [7]).some((d) => (signs[p] + d - 1) % 12 === (asc + houses[0] - 1) % 12)) out.push({ how: "aspects", house: houses[0] })
  return out
}

/** One method's questions for one candidate. A question answers 1, 0, or null when the date is too vague for it. */
interface Judge {
  tests: TestId[]
  /** Answers that don't depend on the date come with their own usual rate. */
  fixed?: (kind: EventKind) => { hit: number; usual: number; lord: string } | null
  ask: (kind: EventKind, when: When) => number[]
  explain: (kind: EventKind, when: When, test: TestId) => Pick<TestResult, "lord" | "links">
}

function parashari(f: Facts, birthMoon: number, yearDays: number): Judge {
  const masks = new Map<EventKind, { connected: boolean[]; varga: boolean[] | null; main: number; lord: number }>()
  const maskOf = (kind: EventKind) => {
    let m = masks.get(kind)
    if (!m) {
      const { houses, varga } = ruleOf(kind).parashari
      const v = varga && f.vargas.get(varga.division)
      const main = (f.ascSign + houses[0] - 1) % 12
      m = {
        connected: PLANET_IDS.map((_, p) => linksOf(p, f.signs, f.ascSign, houses).length > 0),
        varga: v ? PLANET_IDS.map((_, p) => vargaLinks(p, v, varga.house).length > 0) : null,
        main,
        lord: f.signs[LORD_INDEX[main]],
      }
      masks.set(kind, m)
    }
    return m
  }
  const periods = remembered((w) => vimshottariAt(birthMoon, f.ms, w.ms, yearDays))
  const reaches = (from: number, steps: number[], to: number) => from === to || steps.some((d) => (from + d - 1) % 12 === to)
  return {
    tests: ["mahadasha", "antardasha", "pratyantardasha", "varga", "transit"],
    ask(kind, w) {
      const m = maskOf(kind)
      const [a, b, c] = periods(w)
      const jupiter = reaches(w.jupiter, SPECIAL.Jupiter!, m.main) || reaches(w.jupiter, SPECIAL.Jupiter!, m.lord)
      const saturn = reaches(w.saturn, SPECIAL.Saturn!, m.main) || reaches(w.saturn, SPECIAL.Saturn!, m.lord)
      return [+m.connected[a], +m.connected[b], +m.connected[c], m.varga ? +(m.varga[a] || m.varga[b]) : NaN, +(jupiter && saturn)]
    },
    explain(kind, w, test) {
      const { houses, varga } = ruleOf(kind).parashari
      const lords = periods(w)
      if (test === "varga" && varga) {
        const v = f.vargas.get(varga.division)!
        const p = vargaLinks(lords[0], v, varga.house).length ? lords[0] : lords[1]
        return { lord: PLANET_IDS[p], links: vargaLinks(p, v, varga.house) }
      }
      if (test === "transit") return { links: [{ how: "aspects", house: houses[0] }] }
      const p = lords[test === "mahadasha" ? 0 : test === "antardasha" ? 1 : 2]
      return { lord: PLANET_IDS[p], links: linksOf(p, f.signs, f.ascSign, houses) }
    },
  }
}
/** In a divisional chart: standing in or owning its ascendant or the house of the matter. */
function vargaLinks(p: number, v: { asc: number; signs: number[] }, house: number): Link[] {
  const out: Link[] = []
  for (const h of new Set([1, house])) {
    const sign = (v.asc + h - 1) % 12
    if (v.signs[p] === sign) out.push({ how: "in", house: h })
    if (LORD_INDEX[sign] === p) out.push({ how: "owns", house: h })
  }
  return out
}

function kpJudge(f: Facts, kpMoon: number, yearDays: number): Judge {
  const { signifies, subs } = f.kp!
  const periods = remembered((w) => vimshottariAt(kpMoon, f.ms, w.ms, yearDays))
  const wanted = (kind: EventKind) => bits(ruleOf(kind).kp!.houses)
  const houses = (p: number, kind: EventKind): Link[] => ruleOf(kind).kp!.houses.filter((h) => signifies[p] & (1 << h)).map((house) => ({ how: "signifies", house }))
  return {
    tests: ["cusp", "mahadasha", "antardasha", "pratyantardasha"],
    // The promise belongs to the chart, not to a date: its usual rate is how many of the nine planets would do.
    fixed(kind) {
      const mask = wanted(kind)
      const sub = subs[ruleOf(kind).kp!.cusp - 1]
      return { hit: signifies[sub] & mask ? 1 : 0, usual: signifies.filter((s) => s & mask).length / 9, lord: PLANET_IDS[sub] }
    },
    ask(kind, w) {
      const mask = wanted(kind)
      return periods(w).map((p) => (signifies[p] & mask ? 1 : 0))
    },
    explain(kind, w, test) {
      const p = test === "cusp" ? subs[ruleOf(kind).kp!.cusp - 1] : periods(w)[test === "mahadasha" ? 0 : test === "antardasha" ? 1 : 2]
      return { lord: PLANET_IDS[p], links: houses(p, kind) }
    },
  }
}

function jaiminiJudge(f: Facts, yearDays: number): Judge {
  const { years, karakas, signs } = f.chara!
  const at = remembered((w) => charaAt(years, (w.ms - f.ms) / DAY / yearDays))
  const links = (sign: number, kind: EventKind): Link[] => {
    const { karaka, house } = ruleOf(kind).jaimini!
    const k = signs[PLANET_IDS.indexOf(karakas[karaka])]
    return [1, house].flatMap((h): Link[] => {
      const target = (sign + h - 1) % 12
      return k === target ? [{ how: "in", house: h }] : signAspects(k, target) ? [{ how: "aspects", house: h }] : []
    })
  }
  return {
    tests: ["chara-mahadasha", "chara-antardasha"],
    ask: (kind, w) => at(w).map((s) => +(links(s, kind).length > 0)),
    explain(kind, w, test) {
      const sign = at(w)[test === "chara-mahadasha" ? 0 : 1]
      return { lord: SIGNS[sign].name, links: links(sign, kind) }
    },
  }
}

// ---------------------------------------------------------------- helpers
/** Small seeded generator (mulberry32), so the random dates are the same every time for the same request. */
function seeded(text: string): () => number {
  let a = 2166136261
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const pad = (n: number) => String(n).padStart(2, "0")
const EPSILON = 1e-9

export type Reading = { at: string; latitude: number; longitude: number; timezone: string }

/**
 * @param judged Moment and place of the KP ruling planets. Leave it out and none are given, which keeps the result
 *   independent of when it is calculated.
 */
export function rectify(request: RectificationInput, judged?: Reading): RectificationResult {
  const { birth, window, events } = request
  const options = resolveChartOptions(request.options)
  const yearDays = DASHA_YEARS[options.dashaYear].days
  const { latitude, longitude, timezone } = birth.place
  const input = (time: string, date = birth.date): BirthInput => ({ ...birth, date, time })
  const local = (ms: number): Moment => {
    const t = Math.round(ms / 1000) * 1000
    const z = typeof birth.utcOffsetMinutes === "number" ? utcToZoned(new Date(t + birth.utcOffsetMinutes * MINUTE), "UTC") : utcToZoned(new Date(t), timezone)
    return { utc: new Date(t).toISOString(), date: `${String(z.year).padStart(4, "0")}-${pad(z.month)}-${pad(z.day)}`, time: `${pad(z.hour)}:${pad(z.minute)}:${pad(Math.round(z.second ?? 0))}` }
  }

  // The stretch of time.
  let start: number, end: number
  let recordedAt: number | null = null
  if (window.mode === "around") {
    recordedAt = birthInstant(input(window.time)).utc.getTime()
    start = recordedAt - window.minutes * MINUTE
    end = recordedAt + window.minutes * MINUTE
  } else {
    start = birthInstant(input(window.from)).utc.getTime()
    end = birthInstant(input(window.to)).utc.getTime()
    if (end <= start) end = birthInstant(input(window.to, new Date(Date.parse(`${birth.date}T00:00:00Z`) + DAY).toISOString().slice(0, 10))).utc.getTime()
    if (end - start > 25 * 60 * MINUTE || end <= start) throw new ChartInputError("The time range must be shorter than a day.")
  }
  const middle = (start + end) / 2

  // Planets move so little within a day that straight lines between half-hourly positions are exact to 0.1″.
  const knots = Math.max(1, Math.ceil((end - start) / (30 * MINUTE)))
  const step = (end - start) / knots
  const table = PLANET_IDS.map((id) => Array.from({ length: knots + 1 }, (_, k) => siderealLongitude(new Date(start + k * step), id, options.ayanamsa, options.nodeType)))
  const planetAt = (p: number, ms: number) => {
    const k = Math.min(knots - 1, Math.max(0, Math.floor((ms - start) / step)))
    return norm360(table[p][k] + angleDiff(table[p][k + 1], table[p][k]) * ((ms - start) / step - k))
  }
  const jd = middle / DAY + 2440587.5
  /** Added to a longitude of the chosen ayanamsa to give the Krishnamurti one. The two differ by a constant. */
  const toKp = meanAyanamsa(jd, options.ayanamsa) - meanAyanamsa(jd, "krishnamurti")

  const notices: Notice[] = birthWarnings(input(window.mode === "around" ? window.time : window.from), birthInstant(input(window.mode === "around" ? window.time : window.from)).offsetMinutes, makeContext(new Date(middle)).trueObliquity)
    .filter((w): w is typeof w & { code: "historical-india-time" | "polar-latitude" } => w.code !== "strength-unavailable")
  if (typeof birth.utcOffsetMinutes !== "number") {
    if (tzOffsetMinutes(timezone, start) !== tzOffsetMinutes(timezone, end)) notices.push({ code: "clock-change" })
    if (recordedAt !== null && window.mode === "around") {
      const said = window.time.length === 5 ? `${window.time}:00` : window.time.padStart(8, "0")
      if (local(recordedAt).time !== said) notices.push({ code: "missing-time" })
      else if ([20, 30, 60, 120].some((m) => local(recordedAt + m * MINUTE).time === said)) notices.push({ code: "ambiguous-time" })
    }
  }

  // Methods that can be applied here, and the events each has a rule for.
  const supports = (m: MethodId, kind: EventKind) => (m === "parashari" ? true : !!ruleOf(kind)[m])
  let methods = METHOD_IDS.filter((m) => request.methods.includes(m))
  if (methods.includes("kp")) {
    const c = makeContext(new Date(middle), "krishnamurti")
    const fails = [start, middle, end].some((ms) => { const a = angles(makeContext(new Date(ms), "krishnamurti"), latitude, longitude); return !placidusCusps(a.ramc, c.trueObliquity, latitude, 0, 0) })
    if (fails) {
      methods = methods.filter((m) => m !== "kp")
      notices.push({ code: "no-kp" })
    }
  }
  methods = methods.filter((m) => {
    const any = events.some((e) => supports(m, e.kind))
    if (!any) notices.push({ code: "no-events-for", method: m })
    return any
  })
  const kinds = [...new Set(events.map((e) => e.kind))]
  const divisions = [...new Set<VargaDivision>([9, 10, ...kinds.flatMap((k) => (ruleOf(k).parashari.varga ? [ruleOf(k).parashari.varga!.division] : []))])].sort((a, b) => a - b)
  const useKp = methods.includes("kp")
  const useJaimini = methods.includes("jaimini")
  const cuspsAsked = [...new Set(kinds.flatMap((k) => (ruleOf(k).kp ? [ruleOf(k).kp!.cusp] : [])))]

  // Dates: the events (several days across an approximate one) and ordinary dates of the same years.
  const sky = new Map<number, When>()
  const when = (ms: number): When => {
    let w = sky.get(ms)
    if (!w) sky.set(ms, (w = { ms, jupiter: Math.floor(siderealLongitude(new Date(ms), "Jupiter", options.ayanamsa) / 30), saturn: Math.floor(siderealLongitude(new Date(ms), "Saturn", options.ayanamsa) / 30) }))
    return w
  }
  const samples = events.map((e) => {
    const { days, samples: n } = PRECISIONS[e.precision]
    const noon = Date.parse(`${e.date}T12:00:00Z`) - tzOffsetMinutes(timezone, Date.parse(`${e.date}T12:00:00Z`)) * MINUTE
    return Array.from({ length: n }, (_, i) => when(Math.max(end + MINUTE, noon + (n === 1 ? 0 : (i / (n - 1)) * 2 - 1) * days * DAY)))
  })
  const mids = samples.map((s) => s[(s.length - 1) / 2])
  const YEAR = 365.25 * DAY
  let from = Math.max(end + DAY, Math.min(...mids.map((w) => w.ms)) - SETTINGS.ordinaryMarginYears * YEAR)
  let to = Math.max(...mids.map((w) => w.ms)) + SETTINGS.ordinaryMarginYears * YEAR
  if (to - from < SETTINGS.ordinaryMinYears * YEAR) {
    from = Math.max(end + DAY, (from + to - SETTINGS.ordinaryMinYears * YEAR) / 2)
    to = from + SETTINGS.ordinaryMinYears * YEAR
  }
  const ordinary = Array.from({ length: SETTINGS.ordinaryDates }, (_, i) => when(Math.round(from + ((i + 0.5) / SETTINGS.ordinaryDates) * (to - from))))

  // One candidate: everything the methods read, and a key that changes when any of it does.
  /** `keys`: what each method looks at. A method is asked again only where its own key changes, so its result is the same whichever others run. */
  type Keyed = Facts & { key: string; keys: Record<MethodId, string> }
  const factsAt = (ms: number): Keyed => {
    const lon = PLANET_IDS.map((_, p) => planetAt(p, ms))
    const ctx = makeContext(new Date(ms), options.ayanamsa)
    const ang = angles(ctx, latitude, longitude)
    const signs = lon.map((l) => Math.floor(l / 30) % 12)
    const ascSign = Math.floor(ang.ascendant / 30) % 12
    const vargas: Facts["vargas"] = new Map(divisions.map((d) => [d, { asc: vargaSign(ang.ascendant, d), signs: lon.map((l) => vargaSign(l, d)) }]))
    const key: (number | string)[] = [ascSign, ...signs]
    for (const v of vargas.values()) key.push(v.asc, ...v.signs)
    const kpKey: (number | string)[] = []
    const charaKey: (number | string)[] = []
    if (methods.includes("parashari")) for (const w of mids) key.push(vimshottariAt(lon[1], ms, w.ms, yearDays).join(""))
    let kp: Facts["kp"] = null
    if (useKp) {
      const shift = (x: number) => norm360(x + toKp)
      const tropical = placidusCusps(ang.ramc, ctx.trueObliquity, latitude, norm360(ang.ascendant + ctx.trueAyanamsa), norm360(ang.midheaven + ctx.trueAyanamsa))
      if (!tropical) throw new ChartInputError("KP cusps can't be calculated for this place.")
      const cusps = tropical.map((c) => shift(c - ctx.trueAyanamsa))
      const inHouse = lon.map((l) => houseOfCusps(shift(l), cusps))
      const owned = PLANET_IDS.map((_, p) => cusps.reduce((m, c, h) => (LORD_INDEX[Math.floor(c / 30) % 12] === p ? m | (1 << (h + 1)) : m), 0))
      const own = PLANET_IDS.map((_, p) => {
        // A node also stands for the lord of the sign it is in.
        const agent = NODES.includes(p) ? owned[LORD_INDEX[Math.floor(shift(lon[p]) / 30) % 12]] : 0
        return owned[p] | (1 << inHouse[p]) | agent
      })
      const stars = lon.map((l) => PLANET_IDS.indexOf(lordsOf(shift(l)).star))
      kp = { asc: cusps[0], subs: cusps.map((c, i) => (cuspsAsked.includes(i + 1) || i === 0 ? PLANET_IDS.indexOf(lordsOf(c).sub) : -1)), signifies: PLANET_IDS.map((_, p) => own[p] | own[stars[p]]) }
      kpKey.push(...kp.subs, ...kp.signifies)
      for (const w of mids) kpKey.push(vimshottariAt(shift(lon[1]), ms, w.ms, yearDays).join(""))
    }
    let chara: Facts["chara"] = null
    if (useJaimini) {
      const byId = <T,>(list: T[]) => Object.fromEntries(PLANET_IDS.map((id, i) => [id, list[i]])) as Record<PlanetId, T>
      const degrees = byId(lon.map((l) => l % 30))
      chara = { years: charaYears({ ascSign, planetSigns: byId(signs), planetDegrees: degrees }), karakas: charaKarakas(degrees), signs }
      charaKey.push(ascSign, ...signs, ...chara.years.years, Object.values(chara.karakas).join(""))
    }
    const keys = { parashari: key.join(), kp: kpKey.join(), jaimini: charaKey.join() }
    return { ms, lon, asc: ang.ascendant, ascSign, signs, kp, chara, vargas, keys, key: Object.values(keys).join("|") }
  }

  // Scan: look every few seconds, then halve each gap whose two ends differ until the change is located.
  const width = end - start
  const look = Math.min(60_000, Math.max(5_000, width / 720))
  const edges: number[] = [start]
  const locate = (a: Keyed, b: Keyed) => {
    if (a.key === b.key) return
    if (b.ms - a.ms <= SETTINGS.resolutionSeconds * 1000) return void edges.push(b.ms)
    const m = factsAt(Math.round((a.ms + b.ms) / 2))
    locate(a, m)
    locate(m, b)
  }
  const looks = Math.ceil(width / look)
  let before = factsAt(start)
  for (let i = 1; i <= looks; i++) {
    const next = factsAt(Math.min(end, Math.round(start + (i / looks) * width)))
    locate(before, next)
    before = next
  }
  edges.push(end)
  const pieces = edges.slice(1).flatMap((b, i) => (b > edges[i] ? [{ start: edges[i], end: b, facts: factsAt((edges[i] + b) / 2) }] : []))
  // Neighbours that are the same for a method, as one piece.
  const piecesFor = (method: MethodId): typeof pieces => {
    const out: { start: number; end: number; facts: Keyed; joined?: boolean }[] = []
    for (const p of pieces) {
      const last = out.at(-1)
      if (last && last.facts.keys[method] === p.facts.keys[method]) Object.assign(last, { end: p.end, joined: true })
      else out.push({ ...p })
    }
    return out.map(({ joined, ...p }) => (joined ? { ...p, facts: factsAt((p.start + p.end) / 2) } : p))
  }
  const recordedIn = (pieces: { end: number }[]) => (recordedAt === null ? -1 : Math.max(0, pieces.findIndex((p) => recordedAt! < p.end)))

  const judge = (m: MethodId, f: Facts): Judge => (m === "parashari" ? parashari(f, f.lon[1], yearDays) : m === "kp" ? kpJudge(f, norm360(f.lon[1] + toKp), yearDays) : jaiminiJudge(f, yearDays))

  const snapshot = (exact: number): Snapshot => {
    const ms = Math.round(exact / 1000) * 1000
    const f = factsAt(ms)
    return {
      ...local(ms),
      ascendant: { sign: SIGNS[f.ascSign].name, degree: f.asc % 30 },
      vargas: Object.fromEntries([...f.vargas].map(([d, v]) => [`D${d}`, SIGNS[v.asc].name])),
      ...(f.kp && { kp: lordsOf(f.kp.asc) }),
    }
  }

  const run = (method: MethodId): MethodResult => {
    const pieces = piecesFor(method)
    const recordedPiece = recordedIn(pieces)
    const used = events.flatMap((e, i) => (supports(method, e.kind) ? [i] : []))
    const mine = used.map((i) => events[i])
    // The shortest Dasha period is left out for dates known only to the year: it is shorter than the uncertainty.
    const vague = (e: LifeEvent) => e.precision === "year"
    const forms = [...new Set(mine.map((e) => `${e.kind}|${vague(e)}`))]
    const formOf = mine.map((e) => forms.indexOf(`${e.kind}|${vague(e)}`))
    const N = pieces.length
    const R = ordinary.length
    const offsets = mine.map(() => 0)
    let total = 0
    mine.forEach((_, i) => ((offsets[i] = total), (total += samples[used[i]].length)))
    const bySample = new Float32Array(N * total)
    const byOrdinary = new Float32Array(N * R * forms.length)

    const average = (answers: number[], usual: number[], skip: number, extra: number) => {
      let sum = extra
      let n = Number.isNaN(extra) ? 0 : 1
      if (!n) sum = 0
      for (let t = 0; t < answers.length; t++) if (t !== skip && !Number.isNaN(usual[t])) { sum += answers[t] - usual[t]; n++ }
      return n ? sum / n : 0
    }
    const usualOf = (j: Judge, kind: EventKind) => {
      const answers = ordinary.map((w) => j.ask(kind, w))
      return { answers, usual: answers[0].map((_, t) => answers.reduce((s, a) => s + a[t], 0) / R) }
    }
    // Place of the Pratyantardasha among the answers that depend on the date.
    const pratyantar = method === "jaimini" ? -1 : 2

    pieces.forEach((piece, c) => {
      const j = judge(method, piece.facts)
      const cache = new Map<EventKind, ReturnType<typeof usualOf>>()
      const usualFor = (k: EventKind) => { let u = cache.get(k); if (!u) cache.set(k, (u = usualOf(j, k))); return u }
      const extraFor = (k: EventKind) => { const x = j.fixed?.(k); return x ? x.hit - x.usual : NaN }
      forms.forEach((form, q) => {
        const [kind, isVague] = form.split("|") as [EventKind, string]
        const { answers, usual } = usualFor(kind)
        const extra = extraFor(kind)
        for (let r = 0; r < R; r++) byOrdinary[(c * forms.length + q) * R + r] = average(answers[r], usual, isVague === "true" ? pratyantar : -1, extra)
      })
      mine.forEach((e, i) => {
        const { usual } = usualFor(e.kind)
        const extra = extraFor(e.kind)
        samples[used[i]].forEach((w, s) => (bySample[c * total + offsets[i] + s] = average(j.ask(e.kind, w), usual, vague(e) ? pratyantar : -1, extra)))
      })
    })

    // Weights: how exact the date is, and less for the third event of one kind of matter than for the first of another.
    const weightsFor = (keep: (i: number) => boolean) => {
      const count = new Map<string, number>()
      mine.forEach((e, i) => keep(i) && count.set(ruleOf(e.kind).group, (count.get(ruleOf(e.kind).group) ?? 0) + 1))
      const w = mine.map((e, i) => (keep(i) ? PRECISIONS[e.precision].weight / Math.sqrt(count.get(ruleOf(e.kind).group)!) : 0))
      const sum = w.reduce((a, b) => a + b, 0)
      return w.map((x) => (sum ? x / sum : 0))
    }
    const eventScore = (c: number, i: number, at?: "first" | "last") => {
      const n = samples[used[i]].length
      const o = c * total + offsets[i]
      if (at) return bySample[o + (at === "first" ? 0 : n - 1)]
      let sum = 0
      for (let s = 0; s < n; s++) sum += bySample[o + s]
      return sum / n
    }
    const scan = (weights: number[], shifted = -1, at?: "first" | "last") => {
      const out = new Float64Array(N)
      for (let c = 0; c < N; c++) for (let i = 0; i < mine.length; i++) if (weights[i]) out[c] += weights[i] * eventScore(c, i, i === shifted ? at : undefined)
      return out
    }
    const all = weightsFor(() => true)
    const base = scan(all)

    // Repeated scans.
    const scans: Float64Array[] = [base]
    if (mine.length > 1) mine.forEach((_, i) => scans.push(scan(weightsFor((k) => k !== i))))
    const groups = [...new Set(mine.map((e) => ruleOf(e.kind).group))]
    if (groups.length > 1) for (const g of groups) if (mine.filter((e) => ruleOf(e.kind).group === g).length > 1) scans.push(scan(weightsFor((k) => ruleOf(mine[k].kind).group !== g)))
    mine.forEach((e, i) => { if (samples[used[i]].length > 1) scans.push(scan(all, i, "first"), scan(all, i, "last")) })

    // Every piece's share of the wins: pieces that tie share one win by their length.
    const wins = new Float64Array(N)
    for (const s of scans) {
      let top = -Infinity
      for (const x of s) if (x > top) top = x
      const tied = pieces.flatMap((_, c) => (s[c] >= top - EPSILON ? [c] : []))
      const long = tied.reduce((a, c) => a + pieces[c].end - pieces[c].start, 0)
      for (const c of tied) wins[c] += (pieces[c].end - pieces[c].start) / long / scans.length
    }

    const resultOf = (c: number): EventResult[] => {
      const j = judge(method, pieces[c].facts)
      return mine.map((e, i) => {
        const { usual } = usualOf(j, e.kind)
        const dates = samples[used[i]]
        const answers = dates.map((w) => j.ask(e.kind, w))
        const fixed = j.fixed?.(e.kind)
        const middleDate = dates[(dates.length - 1) / 2]
        const dated = j.tests.filter((t) => t !== "cusp")
        const tests: TestResult[] = dated.flatMap((id, t) => (Number.isNaN(usual[t]) || (vague(e) && t === pratyantar) ? [] : [{ id, hit: answers.reduce((s, a) => s + a[t], 0) / answers.length, usual: usual[t], ...j.explain(e.kind, middleDate, id) }]))
        if (fixed) tests.unshift({ id: "cusp", hit: fixed.hit, usual: fixed.usual, ...j.explain(e.kind, middleDate, "cusp") })
        const score = eventScore(c, i)
        return { event: used[i], score, verdict: score >= SETTINGS.clearDifference ? "supports" : score <= -SETTINGS.clearDifference ? "conflicts" : "neutral", tests }
      })
    }

    // Windows: neighbouring pieces that led at least one scan.
    const spans: { from: number; to: number }[] = []
    for (let c = 0; c < N; c++) {
      if (!(wins[c] > 0)) continue
      const last = spans.at(-1)
      if (last && pieces[c].start - pieces[last.to].end <= SETTINGS.joinSeconds * 1000) last.to = c
      else spans.push({ from: c, to: c })
    }
    const windows = spans
      .map(({ from: a, to: b }) => {
        let stability = 0
        let peak = a
        for (let c = a; c <= b; c++) {
          stability += wins[c]
          const longer = pieces[c].end - pieces[c].start > pieces[peak].end - pieces[peak].start
          if (base[c] > base[peak] + EPSILON || (base[c] > base[peak] - EPSILON && longer)) peak = c
        }
        return { a, b, stability, peak }
      })
      .sort((x, y) => y.stability - x.stability || base[y.peak] - base[x.peak] || x.a - y.a)
      .slice(0, 6)
      .map(({ a, b, stability, peak }): TimeWindow => ({
        start: local(pieces[a].start), end: local(pieces[b].end), seconds: Math.round((pieces[b].end - pieces[a].start) / 1000), stability, score: base[peak] * 100,
        best: snapshot((pieces[peak].start + pieces[peak].end) / 2), events: resultOf(peak),
      }))

    // The same search with random dates.
    const random = seeded(JSON.stringify([birth.date, latitude, longitude, start, end, events.map((e) => [e.kind, e.date, e.precision]), method, RULES_VERSION]))
    let best = -Infinity
    let worst = Infinity
    for (const x of base) { if (x > best) best = x; if (x < worst) worst = x }
    // One candidate at a time: its answers lie together in memory.
    const sets = SETTINGS.randomSets
    const picks = Int32Array.from({ length: sets * mine.length }, () => Math.floor(random() * R))
    const tops = new Float64Array(sets).fill(-Infinity)
    for (let c = 0; c < N; c++) {
      for (let set = 0; set < sets; set++) {
        let x = 0
        for (let i = 0; i < mine.length; i++) x += all[i] * byOrdinary[(c * forms.length + formOf[i]) * R + picks[set * mine.length + i]]
        if (x > tops[set]) tops[set] = x
      }
    }
    const asGood = tops.reduce((n, top) => n + +(top >= best - 1e-7), 0)

    // How much it means.
    const share = (asGood + 1) / (SETTINGS.randomSets + 1)
    const lead = windows[0]
    const exact = mine.filter((e) => e.precision === "day").length
    const { minimum, weak, moderate, good } = SETTINGS
    const stops: Reason[] = []
    if (mine.length < minimum.events) stops.push("few-events")
    if (groups.length < minimum.groups) stops.push("few-areas")
    if (best - worst < EPSILON) stops.push("no-difference")
    if (share > weak.randomShare) stops.push("like-random")
    if (lead.stability < weak.stability) stops.push("unstable")
    const missing = (t: { randomShare: number; stability: number; events: number; groups: number; exact: number }): Reason[] => [
      ...(mine.length < t.events ? ["few-events" as const] : []), ...(groups.length < t.groups ? ["few-areas" as const] : []), ...(exact < t.exact ? ["few-exact" as const] : []),
      ...(share > t.randomShare ? ["like-random" as const] : []), ...(lead.stability < t.stability ? ["unstable" as const] : []),
    ]
    const toModerate = missing(moderate)
    const toGood: Reason[] = [...missing(good), ...(lead.seconds > good.widthMinutes * 60 ? ["wide-window" as const] : [])]
    const [confidence, reasons]: [Confidence, Reason[]] = stops.length ? ["inconclusive", stops] : toModerate.length ? ["weak", toModerate] : toGood.length ? ["moderate", toGood] : ["good", []]

    const BINS = 240
    const timeline = new Array<number>(BINS).fill(-Infinity)
    pieces.forEach((p, c) => {
      const first = Math.min(BINS - 1, Math.floor(((p.start - start) / width) * BINS))
      const last = Math.min(BINS - 1, Math.max(first, Math.ceil(((p.end - start) / width) * BINS) - 1))
      for (let b = first; b <= last; b++) timeline[b] = Math.max(timeline[b], base[c] * 100)
    })
    let higher = 0
    if (recordedPiece >= 0) pieces.forEach((p, c) => { if (base[c] > base[recordedPiece] + EPSILON) higher += (p.end - p.start) / width })
    return {
      method, used, windows, timeline: timeline.map((x) => Math.round(x * 10) / 10), random: { sets: SETTINGS.randomSets, asGood }, scans: scans.length, confidence, reasons,
      recorded: recordedPiece < 0 ? null : { score: base[recordedPiece] * 100, higher, events: resultOf(recordedPiece) },
    }
  }

  const results = methods.map(run)
  // Methods that point elsewhere hold the best grade back.
  const [first, ...others] = results
  if (first?.confidence === "good" && others.some((o) => o.confidence !== "inconclusive" && !(o.windows[0].start.utc < first.windows[0].end.utc && first.windows[0].start.utc < o.windows[0].end.utc))) {
    first.confidence = "moderate"
    first.reasons = ["methods-differ"]
  }

  // When the ascendants (and, for KP, the sub-lord of the first cusp) change.
  const changes: Change[] = []
  const starts: Record<string, string> = {}
  const track = (what: string, of: (f: Facts) => string) => {
    let last = (starts[what] = of(pieces[0].facts))
    for (const p of pieces.slice(1)) {
      const now = of(p.facts)
      if (now !== last) changes.push({ what, at: local(p.start), minute: (p.start - start) / MINUTE, to: now })
      last = now
    }
  }
  track("D1", (f) => SIGNS[f.ascSign].name)
  for (const d of divisions) track(`D${d}`, (f) => SIGNS[f.vargas.get(d)!.asc].name)
  if (useKp) track("KP", (f) => PLANET_IDS[f.kp!.subs[0]])
  track("Moon", (f) => SIGNS[f.signs[1]].name)

  const shownAt = first ? Date.parse(first.windows[0].best.utc) : null
  return tidy({
    engine: ENGINE_VERSION, rules: RULES_VERSION, options,
    window: { start: local(start), end: local(end), minutes: width / MINUTE },
    recorded: recordedAt === null ? null : snapshot(recordedAt),
    candidates: pieces.length, methods: results, starts, changes,
    pranapada: shownAt === null ? null : pranapadaAt(shownAt, factsAt(shownAt), latitude, longitude, options),
    ruling: useKp && judged ? { at: judged.at, planets: rulingPlanets(judged) } : null,
    notices,
  })
}
/** Four decimals are plenty for shares, scores and degrees, and keep saved reports small. */
const tidy = (r: RectificationResult): RectificationResult => JSON.parse(JSON.stringify(r, (_, v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v)))

/**
 * Pranapada, BPHS 3.71-74: one sign for every 15 palas (6 minutes) since sunrise, counted from the Sun when it is in
 * a movable sign, from the 9th from it (+240°) in a fixed and the 5th (+120°) in a dual sign. The verses call a
 * birth auspicious with it in houses 4, 5, 9, 10 or 11; one of the two versions read adds the 2nd.
 */
function pranapadaAt(ms: number, f: Facts, latitude: number, longitude: number, options: ResolvedChartOptions): RectificationResult["pranapada"] {
  const rise = sunEvents(new Date(ms), latitude, longitude, options.sunrise).previousSunrise
  if (!rise) return null
  const sign = Math.floor(pranapadaLongitude(f.lon[0], (ms - rise.getTime()) / MINUTE) / 30)
  const house = houseFrom(f.ascSign, sign)
  return { sign: SIGNS[sign].name, house, listed: house === 2 ? "disputed" : [4, 5, 9, 10, 11].includes(house) ? "yes" : "no" }
}
export const pranapadaLongitude = (sun: number, minutesSinceSunrise: number) => norm360(sun + [0, 240, 120][Math.floor(norm360(sun) / 30) % 3] + (minutesSinceSunrise / 6) * 30)

/** Lord of the day, sign and star lords of the Moon and the ascendant, Krishnamurti ayanamsa, without repeats. */
function rulingPlanets({ at, latitude, longitude, timezone }: Reading): PlanetId[] {
  const date = new Date(at)
  const moon = lordsOf(siderealLongitude(date, "Moon", "krishnamurti"))
  const asc = lordsOf(angles(makeContext(date, "krishnamurti"), latitude, longitude).ascendant)
  const dawn = sunEvents(date, latitude, longitude).previousSunrise ?? date
  const weekday = new Date(dawn.getTime() + tzOffsetMinutes(timezone, dawn.getTime()) * MINUTE).getUTCDay()
  return [...new Set([asc.star, asc.sign, moon.star, moon.sign, WEEKDAY_LORDS[weekday]])]
}

export const kpAyanamsaLabel = AYANAMSAS.krishnamurti.label
