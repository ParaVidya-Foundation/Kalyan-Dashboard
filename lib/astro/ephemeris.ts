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
import { DEG, norm360 } from "./math"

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
  const ascTropical = norm360(Math.atan2(Math.cos(r), -(Math.sin(r) * Math.cos(eps) + Math.tan(phi) * Math.sin(eps))) / DEG)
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

export interface SunEvents {
  sunrise: Date | null
  sunset: Date | null
  /** Sunrise preceding (or equal to) the instant — start of the Vedic day. */
  previousSunrise: Date | null
  nextSunrise: Date | null
}

/**
 * Sunrise/sunset around an instant. Uses the upper limb with standard
 * atmospheric refraction (the convention of most modern panchangas).
 */
export function sunEvents(date: Date, latitude: number, longitude: number): SunEvents {
  const observer = new A.Observer(latitude, longitude, 0)
  const t = A.MakeTime(date)
  const prevRise = A.SearchRiseSet(A.Body.Sun, observer, +1, t, -1.5)
  const nextRise = A.SearchRiseSet(A.Body.Sun, observer, +1, t, 1.5)
  const startOfDay = prevRise ?? t.AddDays(-1)
  const sunset = A.SearchRiseSet(A.Body.Sun, observer, -1, startOfDay, 1.5)
  return {
    sunrise: prevRise?.date ?? null,
    sunset: sunset?.date ?? null,
    previousSunrise: prevRise?.date ?? null,
    nextSunrise: nextRise?.date ?? null,
  }
}

/**
 * Find the instant (near `around`) when the sidereal Sun reaches `targetLon`.
 * Used for solar returns (Varshaphala).
 */
export function findSunLongitude(targetLon: number, around: Date, ayanamsaId: AyanamsaId = "lahiri"): Date {
  const diffAt = (ms: number) => {
    let d = siderealLongitude(new Date(ms), "Sun", ayanamsaId) - targetLon
    if (d > 180) d -= 360
    if (d < -180) d += 360
    return d
  }
  // Sun moves ~0.9856°/day; start with a linear estimate then bisect.
  let lo = around.getTime() - 4 * 86400000
  let hi = around.getTime() + 4 * 86400000
  let dlo = diffAt(lo)
  let dhi = diffAt(hi)
  let guard = 0
  while (dlo > 0 && guard++ < 10) {
    lo -= 4 * 86400000
    dlo = diffAt(lo)
  }
  guard = 0
  while (dhi < 0 && guard++ < 10) {
    hi += 4 * 86400000
    dhi = diffAt(hi)
  }
  for (let i = 0; i < 60 && hi - lo > 500; i++) {
    const mid = (lo + hi) / 2
    if (diffAt(mid) < 0) lo = mid
    else hi = mid
  }
  return new Date(Math.round((lo + hi) / 2))
}
