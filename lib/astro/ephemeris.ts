/**
 * Low-level ephemeris layer built on astronomy-engine (MIT, pure JS, VSOP87 /
 * NASA lunar theory, IAU 2000B nutation). Accuracy is better than 1 arcminute
 * for all grahas between 1700 and 2200, well inside a nakshatra pada (3°20').
 *
 * All longitudes returned here are SIDEREAL unless the name says "tropical".
 */
import * as A from "astronomy-engine"
import { meanAyanamsa, type AyanamsaId } from "./ayanamsa"
import type { PlanetId } from "./constants"
import { bisectRoot, DEG, norm360 } from "./math"

export type NodeType = "mean" | "true"

export interface EphemerisContext {
  date: Date
  time: A.AstroTime
  jdUT: number
  jdTT: number
  ayanamsaId: AyanamsaId
  /** Mean ayanamsa (degrees). */
  meanAyanamsa: number
  /** Mean ayanamsa + nutation in longitude: subtract from true-equinox longitudes. */
  trueAyanamsa: number
  trueObliquity: number
  /** Nutation in longitude, degrees. */
  nutationLon: number
}

const J2000 = 2451545.0

export function makeContext(date: Date, ayanamsaId: AyanamsaId = "lahiri"): EphemerisContext {
  const time = A.MakeTime(date)
  const tilt = A.e_tilt(time)
  const jdTT = time.tt + J2000
  const mean = meanAyanamsa(jdTT, ayanamsaId)
  const nutationLon = tilt.dpsi / 3600
  return {
    date,
    time,
    jdUT: time.ut + J2000,
    jdTT,
    ayanamsaId,
    meanAyanamsa: mean,
    trueAyanamsa: mean + nutationLon,
    trueObliquity: tilt.tobl,
    nutationLon,
  }
}

const BODY: Record<Exclude<PlanetId, "Rahu" | "Ketu">, A.Body> = {
  Sun: A.Body.Sun,
  Moon: A.Body.Moon,
  Mars: A.Body.Mars,
  Mercury: A.Body.Mercury,
  Jupiter: A.Body.Jupiter,
  Venus: A.Body.Venus,
  Saturn: A.Body.Saturn,
}

/** Apparent geocentric ecliptic coordinates, true equinox of date. */
function tropicalEcliptic(body: A.Body, time: A.AstroTime): { lon: number; lat: number; dist: number } {
  const vec = A.GeoVector(body, time, true)
  const ecl = A.Ecliptic(vec)
  return { lon: ecl.elon, lat: ecl.elat, dist: ecl.vec.Length() }
}

/** Mean lunar ascending node, mean equinox of date (Meeus, Astronomical Algorithms 47.7). */
function meanNodeTropical(jdTT: number): number {
  const T = (jdTT - J2000) / 36525
  return norm360(125.0445479 - 1934.1362891 * T + 0.0020754 * T * T + (T * T * T) / 467441 - (T * T * T * T) / 60616000)
}

/** Osculating ("true") lunar ascending node, true equinox of date. */
function trueNodeTropical(time: A.AstroTime): number {
  const state = A.RotateState(A.Rotation_EQJ_ECT(time), A.GeoMoonState(time))
  const hx = state.y * state.vz - state.z * state.vy
  const hy = state.z * state.vx - state.x * state.vz
  return norm360(Math.atan2(hx, -hy) / DEG)
}

export interface RawPlanet {
  id: PlanetId
  /** Sidereal longitude, degrees [0, 360). */
  lon: number
  /** Ecliptic latitude, degrees. */
  lat: number
  /** Daily motion in longitude, degrees/day (negative = retrograde). */
  speed: number
}

function siderealLonAt(id: PlanetId, time: A.AstroTime, ayanamsaId: AyanamsaId, nodeType: NodeType): { lon: number; lat: number } {
  const ctx = makeContextFromTime(time, ayanamsaId)
  if (id === "Rahu" || id === "Ketu") {
    const rahu =
      nodeType === "true"
        ? norm360(trueNodeTropical(time) - ctx.trueAyanamsa)
        : norm360(meanNodeTropical(ctx.jdTT) - ctx.meanAyanamsa)
    return { lon: id === "Rahu" ? rahu : norm360(rahu + 180), lat: 0 }
  }
  const e = tropicalEcliptic(BODY[id], time)
  return { lon: norm360(e.lon - ctx.trueAyanamsa), lat: e.lat }
}

function makeContextFromTime(time: A.AstroTime, ayanamsaId: AyanamsaId) {
  const tilt = A.e_tilt(time)
  const jdTT = time.tt + J2000
  const mean = meanAyanamsa(jdTT, ayanamsaId)
  return { jdTT, meanAyanamsa: mean, trueAyanamsa: mean + tilt.dpsi / 3600 }
}

const SPEED_STEP_DAYS = 0.25

export function planetPosition(ctx: EphemerisContext, id: PlanetId, nodeType: NodeType = "mean"): RawPlanet {
  const now = siderealLonAt(id, ctx.time, ctx.ayanamsaId, nodeType)
  const before = siderealLonAt(id, ctx.time.AddDays(-SPEED_STEP_DAYS), ctx.ayanamsaId, nodeType)
  const after = siderealLonAt(id, ctx.time.AddDays(SPEED_STEP_DAYS), ctx.ayanamsaId, nodeType)
  let delta = after.lon - before.lon
  if (delta > 180) delta -= 360
  if (delta < -180) delta += 360
  return { id, lon: now.lon, lat: now.lat, speed: delta / (2 * SPEED_STEP_DAYS) }
}

/** Sidereal longitude only (fast path, no speed). */
export function siderealLongitude(date: Date, id: PlanetId, ayanamsaId: AyanamsaId = "lahiri", nodeType: NodeType = "mean"): number {
  return siderealLonAt(id, A.MakeTime(date), ayanamsaId, nodeType).lon
}

export interface Angles {
  /** Sidereal ascendant longitude. */
  ascendant: number
  /** Sidereal midheaven (MC) longitude. */
  midheaven: number
  /** Right ascension of the MC (local apparent sidereal time), degrees. */
  ramc: number
}

/**
 * Ascendant and MC for an observer. Latitude north-positive, longitude east-positive.
 */
export function angles(ctx: EphemerisContext, latitude: number, longitude: number): Angles {
  const gast = A.SiderealTime(ctx.time) // hours
  const ramc = norm360(gast * 15 + longitude)
  const eps = ctx.trueObliquity * DEG
  const r = ramc * DEG
  const phi = latitude * DEG
  let ascTropical = norm360(Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) / DEG)
  // Inside the polar circles the formula can return the setting intersection of the
  // ecliptic and horizon. The ascendant is the rising one: its hour angle lies east of the
  // meridian (sin H < 0). Verified against Swiss Ephemeris at 69.65° N (fixtures/houses-swiss-ephemeris.json).
  const l = ascTropical * DEG
  const ra = Math.atan2(Math.sin(l) * Math.cos(eps), Math.cos(l))
  if (Math.sin(r - ra) > 0) ascTropical = norm360(ascTropical + 180)
  const mcTropical = norm360(Math.atan2(Math.sin(r), Math.cos(r) * Math.cos(eps)) / DEG)
  return {
    ascendant: norm360(ascTropical - ctx.trueAyanamsa),
    midheaven: norm360(mcTropical - ctx.trueAyanamsa),
    ramc,
  }
}

export function ascendantAt(date: Date, latitude: number, longitude: number, ayanamsaId: AyanamsaId = "lahiri"): number {
  return angles(makeContext(date, ayanamsaId), latitude, longitude).ascendant
}

export interface ApparentPosition {
  /** Tropical (true equinox of date) ecliptic longitude, degrees [0, 360). */
  tropicalLongitude: number
  /** Ecliptic latitude, degrees. */
  latitude: number
  /** Apparent right ascension, equator and equinox of date, degrees [0, 360). */
  rightAscension: number
  /** Apparent declination, degrees. */
  declination: number
  /** Distance from the Earth's centre, astronomical units. */
  distanceAu: number
}

/**
 * Apparent geocentric position of one of the seven grahas in tropical ecliptic and
 * equatorial (of date) coordinates. Needed for declination-based strengths (Ayana Bala).
 */
export function apparentPosition(ctx: EphemerisContext, id: Exclude<PlanetId, "Rahu" | "Ketu">): ApparentPosition {
  const vec = A.GeoVector(BODY[id], ctx.time, true)
  const ecl = A.Ecliptic(vec)
  const eq = A.EquatorFromVector(A.RotateVector(A.Rotation_EQJ_EQD(ctx.time), vec))
  return {
    tropicalLongitude: norm360(ecl.elon),
    latitude: ecl.elat,
    rightAscension: norm360(eq.ra * 15),
    declination: eq.dec,
    distanceAu: vec.Length(),
  }
}

/**
 * What "sunrise" means. The panchang, weekday (vara) and Gulika/Mandi depend on it.
 * - `upper-limb-refracted` (default): the Sun's top edge touches the horizon, with standard
 *   atmospheric refraction (34′). The usual modern almanac definition.
 * - `centre-refracted`: the centre of the Sun appears on the horizon (refraction 34′).
 * - `centre-geometric`: the centre of the Sun is on the true horizon (no refraction).
 */
export type SunriseMode = "upper-limb-refracted" | "centre-refracted" | "centre-geometric"
export const SUNRISE_MODES: readonly SunriseMode[] = ["upper-limb-refracted", "centre-refracted", "centre-geometric"]

/** Geometric altitude of the Sun's centre at rise/set for the centre-based modes, degrees. */
const CENTRE_ALTITUDE: Record<Exclude<SunriseMode, "upper-limb-refracted">, number> = {
  "centre-refracted": -34 / 60,
  "centre-geometric": 0,
}

function searchSun(observer: A.Observer, direction: 1 | -1, start: A.AstroTime, limitDays: number, mode: SunriseMode): A.AstroTime | null {
  return mode === "upper-limb-refracted"
    ? A.SearchRiseSet(A.Body.Sun, observer, direction, start, limitDays)
    : A.SearchAltitude(A.Body.Sun, observer, direction, start, limitDays, CENTRE_ALTITUDE[mode])
}

export interface SunEvents {
  sunrise: Date | null
  sunset: Date | null
  /** Sunrise preceding (or equal to) the instant — start of the Vedic day. */
  previousSunrise: Date | null
  nextSunrise: Date | null
}

/**
 * Sunrise/sunset around an instant, at sea level, for the given {@link SunriseMode}
 * (default: upper limb with standard refraction). Fields are null where the Sun does
 * not rise or set within the search window (polar day or night).
 */
export function sunEvents(date: Date, latitude: number, longitude: number, mode: SunriseMode = "upper-limb-refracted"): SunEvents {
  const observer = new A.Observer(latitude, longitude, 0)
  const t = A.MakeTime(date)
  const prevRise = searchSun(observer, +1, t, -1.5, mode)
  const nextRise = searchSun(observer, +1, t, 1.5, mode)
  const startOfDay = prevRise ?? t.AddDays(-1)
  const sunset = searchSun(observer, -1, startOfDay, 1.5, mode)
  return {
    sunrise: prevRise?.date ?? null,
    sunset: sunset?.date ?? null,
    previousSunrise: prevRise?.date ?? null,
    nextSunrise: nextRise?.date ?? null,
  }
}

/**
 * First moonrise and moonset in [from, to), null when there is none. As in Panchang almanacs, the
 * Moon's centre is on the true horizon (no refraction); its edge is visible about 4 minutes earlier.
 */
export function moonEvents(from: Date, to: Date, latitude: number, longitude: number): { moonrise: Date | null; moonset: Date | null } {
  const observer = new A.Observer(latitude, longitude, 0)
  const days = (to.getTime() - from.getTime()) / 86400000
  const find = (direction: 1 | -1) => A.SearchAltitude(A.Body.Moon, observer, direction, A.MakeTime(from), days, 0)?.date ?? null
  return { moonrise: find(1), moonset: find(-1) }
}

const DAY_MS = 86400000

/**
 * Scan step per body, days. Each is under half the shortest interval between two stations
 * measured hourly over 1990–2050 (Mercury 19.75 d, Venus 40.75 d, Mars 60 d, Jupiter 117.5 d,
 * Saturn 133.75 d), so no retrograde loop fits between two samples. The Sun, the Moon and
 * the mean node have no stations; their step only has to keep one sample interval well under
 * a revolution. The true (osculating) node turns often: runs shorter than its 0.25-day step
 * span under 0.06″ (measured at 10-minute resolution over 2000–2010) and are not resolved.
 */
const CROSSING_STEP_DAYS: Record<PlanetId, number> = {
  Sun: 1,
  Moon: 0.25,
  Mercury: 1,
  Venus: 2,
  Mars: 2,
  Jupiter: 4,
  Saturn: 5,
  Rahu: 2,
  Ketu: 2,
}
const TRUE_NODE_STEP_DAYS = 0.25
/** Half-width of the central difference used to tell the direction of motion, days. */
const DIRECTION_STEP_DAYS = 1 / 96

export interface Crossing {
  /** Instant the body reaches the target longitude (within 1 ms of time). */
  at: Date
  /** True when the body was moving forward (increasing longitude) through the target. */
  direct: boolean
}

export interface SignIngress {
  /** Instant the body crosses the sign boundary (within 1 ms of time). */
  at: Date
  /** Sign entered, 0 = Aries … 11 = Pisces. */
  sign: number
  /** Sign left. */
  from: number
  /** True when moving forward (into the next sign), false when retrograde (back into the previous one). */
  direct: boolean
}

interface Sample {
  t: number
  lon: number
}

function signedDiff(a: number, b: number): number {
  let d = a - b
  if (d > 180) d -= 360
  if (d <= -180) d += 360
  return d
}

/**
 * Samples the longitude every `stepMs` over [startMs, endMs] and adds each station
 * (turning point of the motion, bisected to 1 second) as an extra sample, so that the
 * longitude moves one way only between any two consecutive samples returned.
 * A station is detected where the direction of motion differs between successive
 * steps; one sample either side of the range is taken so stations in the first or
 * last step are found too.
 */
function monotonicSamples(lon: (ms: number) => number, startMs: number, endMs: number, stepMs: number): Sample[] {
  const grid: number[] = [startMs - stepMs]
  for (let t = startMs; t < endMs; t += stepMs) grid.push(t)
  grid.push(endMs, endMs + stepMs)
  const lons = grid.map(lon)
  const h = DIRECTION_STEP_DAYS * DAY_MS
  const motion = (ms: number) => signedDiff(lon(ms + h), lon(ms - h))
  const out: Sample[] = []
  for (let i = 1; i < grid.length - 1; i++) {
    const before = signedDiff(lons[i], lons[i - 1])
    const after = signedDiff(lons[i + 1], lons[i])
    if (before !== 0 && after !== 0 && Math.sign(before) !== Math.sign(after)) {
      const m0 = motion(grid[i - 1])
      const m1 = motion(grid[i + 1])
      // Equal signs here mean two stations inside two steps (a true-node micro-loop): not resolved.
      if (m0 !== 0 && m1 !== 0 && Math.sign(m0) !== Math.sign(m1)) {
        const ts = bisectRoot(motion, grid[i - 1], grid[i + 1], 1000)
        if (ts > startMs && ts < endMs && (!out.length || ts > out[out.length - 1].t)) {
          // Keep samples in time order: the station may fall before or after grid[i].
          if (ts < grid[i]) out.push({ t: ts, lon: lon(ts) }, { t: grid[i], lon: lons[i] })
          else out.push({ t: grid[i], lon: lons[i] }, { t: ts, lon: lon(ts) })
          continue
        }
      }
    }
    if (!out.length || grid[i] > out[out.length - 1].t) out.push({ t: grid[i], lon: lons[i] })
  }
  return out
}

function scanSetup(id: PlanetId, ayanamsaId: AyanamsaId, nodeType: NodeType) {
  const lon = (ms: number) => siderealLongitude(new Date(ms), id, ayanamsaId, nodeType)
  const isTrueNode = nodeType === "true" && (id === "Rahu" || id === "Ketu")
  const stepMs = (isTrueNode ? TRUE_NODE_STEP_DAYS : CROSSING_STEP_DAYS[id]) * DAY_MS
  return { lon, stepMs }
}

/**
 * Every instant in [start, end] at which a body's sidereal longitude equals `targetLon`.
 *
 * Method: sample every CROSSING_STEP_DAYS plus at each station (see monotonicSamples), so
 * the longitude moves one way between consecutive samples, and bisect each sign change of
 * (body − target) to 1 ms. Two crossings either side of a station fall in different
 * intervals, so a target close to a station longitude gives both crossings.
 * A sign change through ±180° (body opposite the target) is not a crossing.
 *
 * Limit: crossings closer to a station than about 1 second of time, or inside a true-node
 * micro-loop shorter than 6 hours (under 0.06″ wide), may merge or be missed.
 */
export function findLongitudeCrossings(
  id: PlanetId,
  targetLon: number,
  start: Date,
  end: Date,
  ayanamsaId: AyanamsaId,
  nodeType: NodeType = "mean",
): Crossing[] {
  const target = norm360(targetLon)
  const { lon, stepMs } = scanSetup(id, ayanamsaId, nodeType)
  const diff = (ms: number) => signedDiff(lon(ms), target)
  const out: Crossing[] = []
  const push = (ms: number, direct: boolean) => {
    const at = Math.round(ms)
    if (out.length && Math.abs(out[out.length - 1].at.getTime() - at) <= 1) return
    out.push({ at: new Date(at), direct })
  }
  const samples = monotonicSamples(lon, start.getTime(), end.getTime(), stepMs)
  for (let i = 0; i + 1 < samples.length; i++) {
    const { t: t0 } = samples[i]
    const { t: t1 } = samples[i + 1]
    const d0 = signedDiff(samples[i].lon, target)
    const d1 = signedDiff(samples[i + 1].lon, target)
    if (Math.abs(d0) >= 90 || Math.abs(d1) >= 90) continue
    if (d0 === 0) push(t0, d1 > d0)
    else if (d1 === 0) push(t1, d1 > d0)
    else if (Math.sign(d0) !== Math.sign(d1)) push(bisectRoot(diff, t0, t1, 1), d1 > d0)
  }
  return out
}

/**
 * Every sign change of a body's sidereal longitude in [start, end], in time order,
 * found the same way as {@link findLongitudeCrossings} (station-aware, bisected to 1 ms).
 * A retrograde re-entry gives a separate event with `direct: false`.
 */
export function findSignIngresses(
  id: PlanetId,
  start: Date,
  end: Date,
  ayanamsaId: AyanamsaId,
  nodeType: NodeType = "mean",
): SignIngress[] {
  return [...ingressesIn(id, start.getTime(), end.getTime(), ayanamsaId, nodeType)]
}

/** The first sign change after `start` and up to `end`, or null. Stops scanning once it is found. */
export function nextSignIngress(id: PlanetId, start: Date, end: Date, ayanamsaId: AyanamsaId, nodeType: NodeType = "mean"): SignIngress | null {
  for (const ingress of ingressesIn(id, start.getTime(), end.getTime(), ayanamsaId, nodeType)) return ingress
  return null
}

/**
 * Sign changes depend on the sky only, never on a person, so they are found once per fixed
 * stretch of calendar time and kept for every later chart this server handles. Fixed stretches
 * also make an instant independent of the range asked for.
 */
const INGRESS_BLOCK_STEPS = 32
/** Entries are a handful of small objects; the limit only stops unusual date ranges from piling up. */
const MAX_INGRESS_BLOCKS = 4000
const ingressBlocks = new Map<string, readonly SignIngress[]>()

function* ingressesIn(id: PlanetId, startMs: number, endMs: number, ayanamsaId: AyanamsaId, nodeType: NodeType): Generator<SignIngress> {
  const blockMs = scanSetup(id, ayanamsaId, nodeType).stepMs * INGRESS_BLOCK_STEPS
  for (let block = Math.floor(startMs / blockMs); block * blockMs < endMs; block++) {
    const key = `${id}|${ayanamsaId}|${nodeType}|${block}`
    let found = ingressBlocks.get(key)
    if (found) ingressBlocks.delete(key) // re-added below as the most recent
    else found = scanSignIngresses(id, new Date(block * blockMs), new Date((block + 1) * blockMs), ayanamsaId, nodeType)
    ingressBlocks.set(key, found)
    if (ingressBlocks.size > MAX_INGRESS_BLOCKS) ingressBlocks.delete(ingressBlocks.keys().next().value!)
    for (const e of found) {
      const at = e.at.getTime()
      if (at > startMs && at <= endMs) yield { ...e, at: new Date(at) }
    }
  }
}

function scanSignIngresses(id: PlanetId, start: Date, end: Date, ayanamsaId: AyanamsaId, nodeType: NodeType): SignIngress[] {
  const { lon, stepMs } = scanSetup(id, ayanamsaId, nodeType)
  const out: SignIngress[] = []
  const samples = monotonicSamples(lon, start.getTime(), end.getTime(), stepMs)
  for (let i = 0; i + 1 < samples.length; i++) {
    const { t: t0, lon: l0 } = samples[i]
    const { t: t1, lon: l1 } = samples[i + 1]
    const move = signedDiff(l1, l0)
    const u1 = l0 + move // unwrapped end longitude
    const forward = move > 0
    // Sign boundaries (multiples of 30°) passed strictly after l0 and up to u1.
    const first = forward ? Math.floor(l0 / 30) + 1 : Math.ceil(l0 / 30) - 1
    const last = forward ? Math.floor(u1 / 30) : Math.ceil(u1 / 30)
    for (let k = first; forward ? k <= last : k >= last; k += forward ? 1 : -1) {
      const boundary = norm360(k * 30)
      const f = (ms: number) => signedDiff(lon(ms), boundary)
      const at = f(t1) === 0 ? t1 : bisectRoot(f, t0, t1, 1)
      const entered = forward ? ((k % 12) + 12) % 12 : (((k - 1) % 12) + 12) % 12
      out.push({
        at: new Date(Math.round(at)),
        sign: entered,
        from: forward ? (entered + 11) % 12 : (entered + 1) % 12,
        direct: forward,
      })
    }
  }
  return out
}

/**
 * The instant nearest to `around` (searching ±20 days) when the sidereal Sun reaches
 * `targetLon`. Used for solar returns (Varshaphala).
 */
export function findSunLongitude(targetLon: number, around: Date, ayanamsaId: AyanamsaId = "lahiri"): Date {
  const span = 20 * DAY_MS
  const hits = findLongitudeCrossings("Sun", targetLon, new Date(around.getTime() - span), new Date(around.getTime() + span), ayanamsaId)
  if (hits.length === 0) throw new RangeError("The Sun does not reach that longitude within 20 days of the given date.")
  return hits.reduce((best, h) => (Math.abs(h.at.getTime() - around.getTime()) < Math.abs(best.at.getTime() - around.getTime()) ? h : best))
    .at
}

/** Quantities behind the Panchang limbs: Moon − Sun (tithi, karana), Moon (nakshatra), Sun + Moon (yoga). */
export type PanchangQuantity = "elongation" | "moon" | "sunPlusMoon"
/** Mean daily motion of each quantity, degrees per day (first guess only). */
const PANCHANG_MEAN_RATE: Record<PanchangQuantity, number> = { elongation: 12.19, moon: 13.18, sunPlusMoon: 14.17 }

/** Sidereal value of a Panchang quantity at `date`, degrees [0, 360). */
export function panchangValue(q: PanchangQuantity, date: Date, ayanamsaId: AyanamsaId = "lahiri"): number {
  const t = A.MakeTime(date)
  const moon = siderealLonAt("Moon", t, ayanamsaId, "mean").lon
  if (q === "moon") return moon
  const sun = siderealLonAt("Sun", t, ayanamsaId, "mean").lon
  return q === "elongation" ? norm360(moon - sun) : norm360(moon + sun)
}

/**
 * The instant near `guess` when quantity `q` equals `target` (degrees). Newton iteration on the
 * computed motion (all three quantities always increase), to better than one second.
 * Throws instead of returning an unconverged time.
 */
export function findPanchangTime(q: PanchangQuantity, target: number, guess: Date, ayanamsaId: AyanamsaId = "lahiri"): Date {
  const STEP_MS = 10 * 60000
  const signed = (x: number) => ((x % 360) + 540) % 360 - 180
  let t = guess.getTime()
  for (let i = 0; i < 25; i++) {
    const v = panchangValue(q, new Date(t), ayanamsaId)
    const rate = signed(panchangValue(q, new Date(t + STEP_MS), ayanamsaId) - v) / STEP_MS
    if (!(rate > 0)) throw new RangeError(`Panchang quantity ${q} is not increasing at ${new Date(t).toISOString()}.`)
    const step = signed(target - v) / rate
    t += step
    if (Math.abs(step) < 500) return new Date(t)
  }
  throw new RangeError(`No convergence finding when ${q} reaches ${target}°.`)
}

/**
 * Start and end of Panchang division `index` (0-based, width `span` degrees) around `date`.
 * The caller passes the index it computed, so the limits always belong to the division shown.
 */
export function panchangSpan(q: PanchangQuantity, span: number, index: number, date: Date, ayanamsaId: AyanamsaId = "lahiri"): { start: Date; end: Date } {
  const v = panchangValue(q, date, ayanamsaId)
  const startLon = index * span
  const endLon = (index + 1) * span
  const perMs = PANCHANG_MEAN_RATE[q] / DAY_MS
  const signedDeg = (x: number) => ((x % 360) + 540) % 360 - 180
  const start = findPanchangTime(q, norm360(startLon), new Date(date.getTime() - signedDeg(v - startLon) / perMs), ayanamsaId)
  const end = findPanchangTime(q, norm360(endLon), new Date(date.getTime() + signedDeg(endLon - v) / perMs), ayanamsaId)
  return { start, end }
}
