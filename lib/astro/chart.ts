/**
 * High-level birth chart (kundli) computation.
 */
import { AYANAMSAS } from "./ayanamsa"
import { computeAshtakavarga, type Contributor } from "./ashtakavarga"
import {
  COMBUSTION_ORB,
  EXALTATION,
  EXALTATION_RANGE_END,
  MOOLATRIKONA,
  MOVABLE_KARANAS,
  NAKSHATRAS,
  NAKSHATRA_SPAN,
  NATURAL_RELATIONS,
  PLANET_ABBR,
  PLANET_IDS,
  SIGNS,
  TITHI_NAMES,
  WEEKDAY_LORDS,
  WEEKDAY_NAMES,
  YOGA_NAMES,
  type PlanetId,
  type SevenPlanet,
} from "./constants"
import { charaDasha, DASHA_YEARS, vimshottariDasha, yoginiDasha } from "./dasha"
import { angles, apparentPosition, ascendantAt, makeContext, panchangSpan, planetPosition, sunEvents, type Angles, type EphemerisContext, type PanchangQuantity, type SunriseMode } from "./ephemeris"
import { angleDiff, houseFrom, norm360 } from "./math"
import { fixedOffsetToUtc, historicalIndiaTimeNote, parseIsoDate, parseTime, tzOffsetMinutes, zonedTimeToUtc } from "./time"
import type {
  Aspect,
  BirthChart,
  BirthInput,
  ChartOptions,
  ChartWarning,
  Dignity,
  House,
  Panchang,
  PlanetPosition,
  PointPosition,
  Upagraha,
  VargaChart,
} from "./types"
import { VARGA_DIVISIONS, VARGA_NAMES, vargaSign } from "./varga"
import { ChartInputError } from "./errors"
import { bhavaChalit, type BhavaChalit } from "./houses"
import { computeBhavaBala, computeShadbala, type ShadbalaInput } from "./shadbala"
import { resolveChartOptions } from "./options"
import { ENGINE_VERSION } from "./version"
import { detectYogas, manglik } from "./yogas"
import { arudhaPadas } from "./traditional"

/** Display label stored in `meta.engine`. The version used for caching is {@link ENGINE_VERSION}. */
export const ENGINE_NAME = `Kalyan Astro Engine ${ENGINE_VERSION} (astronomy-engine)`

export { ChartInputError, ENGINE_VERSION }

export function pointPosition(longitude: number): PointPosition {
  const lon = norm360(longitude)
  const sign = Math.floor(lon / 30) % 12
  // Multiply before dividing so exact boundaries stay exact (e.g. 30° = Krittika pada 2,
  // where dividing by the inexact 13.333…° span gave pada 1).
  const nakshatraIndex = Math.floor((lon * 27) / 360) % 27
  const pada = (Math.floor((lon * 108) / 360) % 4) + 1
  return {
    longitude: lon,
    sign,
    signName: SIGNS[sign].name,
    degree: lon - sign * 30,
    nakshatra: NAKSHATRAS[nakshatraIndex].name,
    nakshatraIndex,
    pada: Math.min(pada, 4),
    nakshatraLord: NAKSHATRAS[nakshatraIndex].lord,
  }
}

/**
 * Dignity by BPHS degree ranges: exaltation (limited for Moon and Mercury, see
 * EXALTATION_RANGE_END), debilitation, moolatrikona, own sign, then the planet's
 * natural relationship with the sign lord.
 */
export function dignityOf(id: PlanetId, longitude: number): Dignity {
  const sign = Math.floor(norm360(longitude) / 30)
  const deg = norm360(longitude) % 30
  if (EXALTATION[id].sign === sign && deg < (EXALTATION_RANGE_END[id] ?? 30)) return "exalted"
  if ((EXALTATION[id].sign + 6) % 12 === sign) return "debilitated"
  const mt = MOOLATRIKONA[id]
  if (mt && mt.sign === sign && deg >= mt.from && deg < mt.to) return "moolatrikona"
  const lord = SIGNS[sign].lord
  if (lord === id) return "own"
  return NATURAL_RELATIONS[id][lord]
}

/** Resolve the birth instant in UTC. */
export function birthInstant(input: BirthInput): { utc: Date; offsetMinutes: number } {
  const d = parseIsoDate(input.date)
  const t = parseTime(input.time)
  if (!d) throw new ChartInputError("Invalid date of birth; expected YYYY-MM-DD.")
  if (!t) throw new ChartInputError("Invalid time of birth; expected HH:mm (24-hour).")
  if (d.year < 1800 || d.year > 2200) throw new ChartInputError("Year of birth must be between 1800 and 2200.")
  const local = { ...d, ...t }
  if (typeof input.utcOffsetMinutes === "number") {
    return { utc: fixedOffsetToUtc(local, input.utcOffsetMinutes), offsetMinutes: input.utcOffsetMinutes }
  }
  try {
    return zonedTimeToUtc(local, input.place.timezone)
  } catch {
    throw new ChartInputError(`Unknown time zone "${input.place.timezone}".`)
  }
}

function computePanchang(
  sunLon: number,
  moonLon: number,
  utc: Date,
  lat: number,
  lon: number,
  timezone: string,
  sunrise: SunriseMode,
  ayanamsa: ChartOptions["ayanamsa"],
): Panchang {
  const diff = norm360(moonLon - sunLon)
  const tithiIndex = Math.floor(diff / 12) // 0..29
  const paksha = tithiIndex < 15 ? "Shukla" : "Krishna"
  const inPaksha = tithiIndex % 15
  const tithiName = inPaksha === 14 ? (paksha === "Shukla" ? "Purnima" : "Amavasya") : TITHI_NAMES[inPaksha]

  const nak = pointPosition(moonLon)
  const yogaIndex = Math.floor((norm360(sunLon + moonLon) * 27) / 360) % 27

  const k = Math.floor(diff / 6) // 0..59
  const karanaName = k === 0 ? "Kimstughna" : k >= 57 ? ["Shakuni", "Chatushpada", "Naga"][k - 57] : MOVABLE_KARANAS[(k - 1) % 7]

  // Start and end instants of each limb (engine 1.7.0), from the same index shown.
  const limits = (q: PanchangQuantity, span: number, index: number) => {
    const r = panchangSpan(q, span, index, utc, ayanamsa)
    return { start: r.start.toISOString(), end: r.end.toISOString() }
  }

  const ev = sunEvents(utc, lat, lon, sunrise)
  // The Vedic day starts at sunrise: use the weekday of the preceding sunrise in local time.
  const dayStart = ev.previousSunrise ?? utc
  const localDayStart = new Date(dayStart.getTime() + tzOffsetMinutes(timezone, dayStart.getTime()) * 60000)
  const weekday = localDayStart.getUTCDay()

  return {
    vara: { index: weekday, name: WEEKDAY_NAMES[weekday], lord: WEEKDAY_LORDS[weekday] },
    tithi: { index: tithiIndex + 1, name: tithiName, paksha, elapsed: (diff % 12) / 12, ...limits("elongation", 12, tithiIndex) },
    nakshatra: {
      index: nak.nakshatraIndex + 1,
      name: nak.nakshatra,
      pada: nak.pada,
      lord: nak.nakshatraLord,
      elapsed: (norm360(moonLon) % NAKSHATRA_SPAN) / NAKSHATRA_SPAN,
      ...limits("moon", NAKSHATRA_SPAN, nak.nakshatraIndex),
    },
    yoga: { index: yogaIndex + 1, name: YOGA_NAMES[yogaIndex], ...limits("sunPlusMoon", NAKSHATRA_SPAN, yogaIndex) },
    karana: { index: k + 1, name: karanaName, ...limits("elongation", 6, k) },
    sunrise: ev.sunrise?.toISOString() ?? null,
    sunset: ev.sunset?.toISOString() ?? null,
  }
}

function computeUpagrahas(
  sunLon: number,
  ascSign: number,
  utc: Date,
  lat: number,
  lon: number,
  timezone: string,
  ayanamsa: ChartOptions["ayanamsa"],
  sunrise: SunriseMode,
): Upagraha[] {
  const dhuma = norm360(sunLon + 133 + 20 / 60)
  const vyatipata = norm360(360 - dhuma)
  const parivesha = norm360(vyatipata + 180)
  const indrachapa = norm360(360 - parivesha)
  const upaketu = norm360(indrachapa + 16 + 40 / 60)
  const list: [string, number][] = [
    ["Dhuma", dhuma],
    ["Vyatipata", vyatipata],
    ["Parivesha", parivesha],
    ["Indrachapa", indrachapa],
    ["Upaketu", upaketu],
  ]

  // Gulika / Mandi: Saturn's eighth-part of the day (or night) of birth.
  const ev = sunEvents(utc, lat, lon, sunrise)
  if (ev.previousSunrise && ev.sunset && ev.nextSunrise) {
    const isDay = utc < ev.sunset
    const start = isDay ? ev.previousSunrise.getTime() : ev.sunset.getTime()
    const end = isDay ? ev.sunset.getTime() : ev.nextSunrise.getTime()
    const localRise = new Date(ev.previousSunrise.getTime() + tzOffsetMinutes(timezone, ev.previousSunrise.getTime()) * 60000)
    const weekday = localRise.getUTCDay()
    const firstLord = isDay ? weekday : (weekday + 4) % 7
    const saturnPart = (6 - firstLord + 14) % 7
    const partLen = (end - start) / 8
    const gulikaTime = new Date(start + saturnPart * partLen)
    const mandiTime = new Date(start + (saturnPart + 0.5) * partLen)
    list.push(["Gulika", ascendantAt(gulikaTime, lat, lon, ayanamsa)])
    list.push(["Mandi", ascendantAt(mandiTime, lat, lon, ayanamsa)])
  }

  return list.map(([name, l]) => {
    const position = pointPosition(l)
    return { name, position, house: houseFrom(ascSign, position.sign) }
  })
}

const SPECIAL_ASPECTS: Partial<Record<PlanetId, number[]>> = {
  Mars: [4, 7, 8],
  Jupiter: [5, 7, 9],
  Saturn: [3, 7, 10],
  Rahu: [5, 7, 9],
  Ketu: [5, 7, 9],
}

function computeAspects(ascSign: number, planets: PlanetPosition[]): Aspect[] {
  const out: Aspect[] = []
  for (const p of planets) {
    for (const distance of SPECIAL_ASPECTS[p.id] ?? [7]) {
      const toSign = (p.sign + distance - 1) % 12
      out.push({
        from: p.id,
        distance,
        toSign,
        toHouse: houseFrom(ascSign, toSign),
        planets: planets.filter((q) => q.sign === toSign && q.id !== p.id).map((q) => q.id),
      })
    }
  }
  return out
}

export function computeVargas(ascLon: number, planets: { id: PlanetId; longitude: number }[]): Record<string, VargaChart> {
  const out: Record<string, VargaChart> = {}
  for (const division of VARGA_DIVISIONS) {
    const map = {} as Record<PlanetId, number>
    for (const p of planets) map[p.id] = vargaSign(p.longitude, division)
    out[`D${division}`] = { division, name: VARGA_NAMES[division].name, ascendantSign: vargaSign(ascLon, division), planets: map }
  }
  return out
}

/** Conditions that make the birth moment or the ascendant uncertain. */
export function birthWarnings(input: BirthInput, appliedOffsetMinutes: number, obliquity: number): ChartWarning[] {
  const out: ChartWarning[] = []
  if (typeof input.utcOffsetMinutes !== "number") {
    const year = Number(input.date.slice(0, 4))
    const note = historicalIndiaTimeNote(input.place.timezone, year, input.place.longitude, appliedOffsetMinutes)
    if (note) out.push({ code: "historical-india-time", message: note })
  }
  if (Math.abs(input.place.latitude) > 90 - obliquity) {
    out.push({
      code: "polar-latitude",
      message:
        "This place is inside a polar circle, where the ecliptic can lie along the horizon: the ascendant can change sign within minutes, so it and the houses counted from it are less reliable than usual.",
    })
  }
  return out
}

/**
 * Inputs for Shadbala at the birth moment, or null when the Sun does not both rise and
 * set around it (no day/night division for Kala Bala).
 */
export function shadbalaInputFor(
  ctx: EphemerisContext,
  ang: Angles,
  raw: { id: PlanetId; lon: number }[],
  bhavas: BhavaChalit,
  utc: Date,
  latitude: number,
  longitude: number,
  timezone: string,
  sunrise: SunriseMode,
): ShadbalaInput | null {
  const ev = sunEvents(utc, latitude, longitude, sunrise)
  if (!ev.previousSunrise || !ev.sunset || !ev.nextSunrise) return null
  const seven = raw.filter((r): r is { id: SevenPlanet; lon: number } => r.id !== "Rahu" && r.id !== "Ketu")
  const longitudes = Object.fromEntries(seven.map((r) => [r.id, r.lon])) as Record<SevenPlanet, number>
  const tropicalLongitudes = Object.fromEntries(seven.map((r) => [r.id, norm360(r.lon + ctx.trueAyanamsa)])) as Record<SevenPlanet, number>
  const rise = ev.previousSunrise.getTime()
  // Civil date (local time) on which the Vedic day began, and its weekday.
  const local = new Date(rise + tzOffsetMinutes(timezone, rise) * 60000)
  const dayJulianDay = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) / 86400000 + 2440587.5
  return {
    longitudes,
    tropicalLongitudes,
    ascendant: ang.ascendant,
    madhya: bhavas.madhya,
    sunHourAngle: angleDiff(ang.ramc, apparentPosition(ctx, "Sun").rightAscension),
    birth: utc.getTime(),
    sunrise: rise,
    sunset: ev.sunset.getTime(),
    nextSunrise: ev.nextSunrise.getTime(),
    dayLord: WEEKDAY_LORDS[local.getUTCDay()],
    dayJulianDay,
    centuriesTT: (ctx.jdTT - 2451545) / 36525,
  }
}

export function computeBirthChart(input: BirthInput, options: ChartOptions = {}): BirthChart {
  const { ayanamsa, nodeType, sunrise, dashaYear } = resolveChartOptions(options)
  const yearDays = DASHA_YEARS[dashaYear].days
  const { latitude, longitude, timezone } = input.place
  if (!(latitude >= -90 && latitude <= 90) || !(longitude >= -180 && longitude <= 180)) {
    throw new ChartInputError("Latitude/longitude out of range.")
  }

  const { utc, offsetMinutes } = birthInstant(input)
  const ctx = makeContext(utc, ayanamsa)
  const ang = angles(ctx, latitude, longitude)
  const ascSign = Math.floor(ang.ascendant / 30)
  const warnings = birthWarnings(input, offsetMinutes, ctx.trueObliquity)

  const raw = PLANET_IDS.map((id) => planetPosition(ctx, id, nodeType))
  const sunLon = raw[0].lon

  const planets: PlanetPosition[] = raw.map((r) => {
    const pos = pointPosition(r.lon)
    const orb = COMBUSTION_ORB[r.id]
    // Nodes: the mean node always moves backwards; the true node is sometimes direct.
    const retrograde = r.speed < 0
    const combust = orb ? Math.abs(angleDiff(r.lon, sunLon)) < orb[retrograde ? 1 : 0] : false
    return {
      ...pos,
      id: r.id,
      abbr: PLANET_ABBR[r.id],
      latitude: r.lat,
      speed: r.speed,
      retrograde,
      house: houseFrom(ascSign, pos.sign),
      signLord: SIGNS[pos.sign].lord,
      dignity: dignityOf(r.id, r.lon),
      combust,
    }
  })
  const byId = Object.fromEntries(planets.map((p) => [p.id, p])) as Record<PlanetId, PlanetPosition>

  const houses: House[] = Array.from({ length: 12 }, (_, i) => {
    const sign = (ascSign + i) % 12
    const lord = SIGNS[sign].lord
    return {
      house: i + 1,
      sign,
      signName: SIGNS[sign].name,
      lord,
      lordHouse: byId[lord].house,
      planets: planets.filter((p) => p.sign === sign).map((p) => p.id),
    }
  })

  const avSigns = { Lagna: ascSign } as Record<Contributor, number>
  for (const p of planets) if (p.id !== "Rahu" && p.id !== "Ketu") avSigns[p.id] = p.sign

  const signs = Object.fromEntries(planets.map((p) => [p.id, p.sign])) as Record<PlanetId, number>
  const degrees = Object.fromEntries(planets.map((p) => [p.id, p.degree])) as Record<PlanetId, number>

  const bhavas = bhavaChalit(ang.ascendant, ang.midheaven, planets)
  const strengthInput = shadbalaInputFor(ctx, ang, raw, bhavas, utc, latitude, longitude, timezone, sunrise)
  let strength: BirthChart["strength"]
  if (strengthInput) {
    const shadbala = computeShadbala(strengthInput)
    strength = { shadbala, bhavaBala: computeBhavaBala(strengthInput, shadbala) }
  } else {
    warnings.push({
      code: "strength-unavailable",
      message: "The Sun does not both rise and set on this day here, so Kala Bala, and with it Shadbala and Bhava Bala, cannot be calculated.",
    })
  }

  return {
    version: 1,
    input,
    meta: {
      utc: utc.toISOString(),
      utcOffsetMinutes: offsetMinutes,
      julianDayUT: ctx.jdUT,
      ayanamsa,
      ayanamsaName: AYANAMSAS[ayanamsa].label,
      ayanamsaValue: ctx.trueAyanamsa,
      nodeType,
      sunrise,
      dashaYear,
      houseSystem: "whole-sign",
      engine: ENGINE_NAME,
      generatedAt: new Date().toISOString(),
      ...(warnings.length ? { warnings } : {}),
    },
    ascendant: pointPosition(ang.ascendant),
    midheaven: pointPosition(ang.midheaven),
    planets,
    houses,
    bhavaChalit: bhavas,
    ...(strength ? { strength } : {}),
    vargas: computeVargas(ang.ascendant, planets),
    panchang: computePanchang(sunLon, byId.Moon.longitude, utc, latitude, longitude, timezone, sunrise, ayanamsa),
    dashas: {
      vimshottari: vimshottariDasha(byId.Moon.longitude, utc, 2, yearDays),
      yogini: yoginiDasha(byId.Moon.longitude, utc, yearDays),
      chara: charaDasha({ ascSign, planetSigns: signs, planetDegrees: degrees }, utc, yearDays),
    },
    ashtakavarga: computeAshtakavarga(avSigns),
    aspects: computeAspects(ascSign, planets),
    yogas: detectYogas(ascSign, planets),
    upagrahas: computeUpagrahas(sunLon, ascSign, utc, latitude, longitude, timezone, ayanamsa, sunrise),
    manglik: manglik(ascSign, planets),
    arudhas: arudhaPadas(ascSign, signs),
  }
}
