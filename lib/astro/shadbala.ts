/**
 * Shadbala (six-fold planetary strength) and Bhava Bala (house strength), in virupas
 * (60 virupas = 1 rupa), after Brihat Parashara Hora Shastra as worked by B.V. Raman,
 * *Graha and Bhava Balas*. Every convention, its source and its validation status is
 * listed in docs/astro-conventions.md ("Strength").
 *
 * The functions are pure: the caller supplies positions and the day's sunrise/sunset
 * (see `shadbalaInputFor` in chart.ts). Values are not rounded here.
 *
 * Client-safe: no ephemeris dependency.
 */
import { MOOLATRIKONA, NATURAL_RELATIONS, SEVEN_PLANETS, SIGNS, type SevenPlanet } from "./constants"
import { sphutaDrishti } from "./drishti"
import { angleDiff, houseFrom, norm360 } from "./math"
import { meanLongitude, meanSunLongitude, type MeanBody } from "./mean-elements"
import { compoundRelation, temporaryRelation, type CompoundRelation } from "./relationships"
import { vargaSign, type VargaDivision } from "./varga"

const DEG = Math.PI / 180
const HOUR_MS = 3600000

// ------------------------------------------------------------------------------------
// Inputs and outputs
// ------------------------------------------------------------------------------------

export interface ShadbalaInput {
  /** Sidereal longitudes of the seven planets, degrees. */
  longitudes: Record<SevenPlanet, number>
  /** Tropical (sayana) longitudes, degrees: for kranti (Ayana Bala) and Cheshta Bala. */
  tropicalLongitudes: Record<SevenPlanet, number>
  /** Sidereal ascendant. */
  ascendant: number
  /** Bhava madhyas 1–12 (Sripati), sidereal; madhya[0] is the ascendant, madhya[9] the MC. */
  madhya: number[]
  /** Hour angle of the Sun, degrees: 0 at upper transit (local apparent noon), ±180 at lower. */
  sunHourAngle: number
  /** Birth instant and the Vedic day around it, as epoch milliseconds. */
  birth: number
  sunrise: number
  sunset: number
  nextSunrise: number
  /** Weekday lord of the Vedic day (the day that began at `sunrise`). */
  dayLord: SevenPlanet
  /** Julian Day at 0h of the civil date on which the Vedic day began. */
  dayJulianDay: number
  /** Julian centuries of TT since J2000.0 at birth. */
  centuriesTT: number
}

export interface SthanaBala {
  uchcha: number
  saptavargaja: number
  ojayugma: number
  kendradi: number
  drekkana: number
  total: number
}

export interface KalaBala {
  nathonnatha: number
  paksha: number
  tribhaga: number
  abda: number
  masa: number
  vara: number
  hora: number
  ayana: number
  /** Always 0: Yuddha Bala is not applied (see `Shadbala.planetaryWars`). */
  yuddha: number
  total: number
}

export interface PlanetShadbala {
  sthana: SthanaBala
  dig: number
  kala: KalaBala
  cheshta: number
  naisargika: number
  drik: number
  /** Sum of the six, virupas. */
  total: number
  rupas: number
  /** BPHS minimum, rupas. */
  required: number
  /** rupas / required: above 1 the planet is strong. */
  ratio: number
}

export interface Shadbala {
  planets: Record<SevenPlanet, PlanetShadbala>
  /** Benefic (true) or malefic (false) for Paksha, Drik and Bhava Drishti Bala. */
  benefic: Record<SevenPlanet, boolean>
  /**
   * Pairs of Mars, Mercury, Jupiter, Venus, Saturn within 1° of longitude (graha yuddha).
   * Yuddha Bala for them is NOT applied: the rule for the winner could not be validated.
   */
  planetaryWars: [SevenPlanet, SevenPlanet][]
}

export interface BhavaStrength {
  bhava: number
  /** Sign (0 = Aries) of the bhava madhya. */
  sign: number
  lord: SevenPlanet
  adhipati: number
  dig: number
  drishti: number
  total: number
  rupas: number
}

// ------------------------------------------------------------------------------------
// Sthana Bala (positional strength)
// ------------------------------------------------------------------------------------

/** Deepest debilitation point: 180° from the deepest exaltation point. */
const DEBILITATION_POINT: Record<SevenPlanet, number> = {
  Sun: 190, // Libra 10°
  Moon: 213, // Scorpio 3°
  Mars: 118, // Cancer 28°
  Mercury: 345, // Pisces 15°
  Jupiter: 275, // Capricorn 5°
  Venus: 177, // Virgo 27°
  Saturn: 20, // Aries 20°
}

/** Uchcha Bala: arc from the debilitation point (0–180°) / 3, so 60 at exaltation, 0 at debilitation. */
export function uchchaBala(planet: SevenPlanet, longitude: number): number {
  return Math.abs(angleDiff(longitude, DEBILITATION_POINT[planet])) / 3
}

/** The seven vargas of Saptavargaja Bala. */
export const SAPTAVARGA: readonly VargaDivision[] = [1, 2, 3, 7, 9, 12, 30]

const RELATION_POINTS: Record<CompoundRelation, number> = {
  "great-friend": 22.5,
  friend: 15,
  neutral: 7.5,
  enemy: 3.75,
  "great-enemy": 1.875,
}

/**
 * Points for one varga: moolatrikona 45 (D1 only, by degree range), own sign 30, else by
 * the compound relationship of the planet to the sign lord (temporary relationships from
 * the rasi chart): 22.5 / 15 / 7.5 / 3.75 / 1.875. Exaltation earns nothing extra here.
 */
export function vargaPoints(planet: SevenPlanet, division: VargaDivision, longitudes: Record<SevenPlanet, number>): number {
  const lon = longitudes[planet]
  if (division === 1) {
    const mt = MOOLATRIKONA[planet]
    const deg = norm360(lon) % 30
    if (mt && Math.floor(norm360(lon) / 30) === mt.sign && deg >= mt.from && deg < mt.to) return 45
  }
  const sign = vargaSign(lon, division)
  const lord = SIGNS[sign].lord
  if (lord === planet) return 30
  const rasiSign = (p: SevenPlanet) => Math.floor(norm360(longitudes[p]) / 30)
  const relation = compoundRelation(NATURAL_RELATIONS[planet][lord], temporaryRelation(rasiSign(planet), rasiSign(lord)))
  return RELATION_POINTS[relation]
}

export function saptavargajaBala(planet: SevenPlanet, longitudes: Record<SevenPlanet, number>): number {
  return SAPTAVARGA.reduce((sum, d) => sum + vargaPoints(planet, d, longitudes), 0)
}

const FEMININE = new Set<SevenPlanet>(["Moon", "Venus"])

/** Ojayugma Bala: 15 for the sign and 15 for the navamsa sign being odd (Moon, Venus: even). */
export function ojayugmaBala(planet: SevenPlanet, longitude: number): number {
  const wantOdd = !FEMININE.has(planet)
  const odd = (sign: number) => sign % 2 === 0 // Aries (0) is the first, odd sign
  const rasi = Math.floor(norm360(longitude) / 30)
  const navamsa = vargaSign(longitude, 9)
  return (odd(rasi) === wantOdd ? 15 : 0) + (odd(navamsa) === wantOdd ? 15 : 0)
}

/** Kendradi Bala by whole sign from the lagna: kendra 60, panaphara 30, apoklima 15. */
export function kendradiBala(longitude: number, ascendant: number): number {
  const h = houseFrom(Math.floor(norm360(ascendant) / 30), Math.floor(norm360(longitude) / 30))
  return [1, 4, 7, 10].includes(h) ? 60 : [2, 5, 8, 11].includes(h) ? 30 : 15
}

/** Drekkana Bala: 15 for male planets in the 1st drekkana, neuter in the 2nd, female in the 3rd. */
export function drekkanaBala(planet: SevenPlanet, longitude: number): number {
  const part = Math.floor((norm360(longitude) % 30) / 10)
  const wanted = planet === "Moon" || planet === "Venus" ? 2 : planet === "Mercury" || planet === "Saturn" ? 1 : 0
  return part === wanted ? 15 : 0
}

// ------------------------------------------------------------------------------------
// Dig Bala (directional strength)
// ------------------------------------------------------------------------------------

/** Bhava (1-based) whose madhya is the planet's powerless point (opposite its strongest bhava). */
const DIG_POWERLESS_BHAVA: Record<SevenPlanet, number> = {
  Sun: 4, // strong in the 10th
  Mars: 4,
  Jupiter: 7, // strong in the 1st
  Mercury: 7,
  Moon: 10, // strong in the 4th
  Venus: 10,
  Saturn: 1, // strong in the 7th
}

/** Dig Bala: arc (0–180°) from the powerless bhava madhya / 3. */
export function digBala(planet: SevenPlanet, longitude: number, madhya: number[]): number {
  return Math.abs(angleDiff(longitude, madhya[DIG_POWERLESS_BHAVA[planet] - 1])) / 3
}

// ------------------------------------------------------------------------------------
// Kala Bala (temporal strength)
// ------------------------------------------------------------------------------------

/**
 * Nathonnatha (diva-ratri) Bala from the Sun's hour angle H: Sun, Jupiter, Venus get
 * 60 × (180 − |H|) / 180 (full at local apparent noon); Moon, Mars, Saturn the
 * complement (full at apparent midnight); Mercury always 60.
 */
export function nathonnathaBala(planet: SevenPlanet, sunHourAngle: number): number {
  if (planet === "Mercury") return 60
  const day = (60 * Math.abs(angleDiff(sunHourAngle, 180))) / 180 // 0 at apparent midnight, 60 at apparent noon
  return planet === "Sun" || planet === "Jupiter" || planet === "Venus" ? day : 60 - day
}

const NATURAL_MALEFICS = new Set<SevenPlanet>(["Sun", "Mars", "Saturn"])

/**
 * Benefic or malefic for Shadbala: Jupiter and Venus benefic; Sun, Mars, Saturn malefic;
 * the Moon benefic when waxing (Moon − Sun < 180°); Mercury benefic when alone in its
 * sign or with more benefics than malefics there, malefic with more malefics, and on a
 * tie takes the nature of the planet nearest to it in longitude. Rahu and Ketu are not counted.
 */
export function beneficMap(longitudes: Record<SevenPlanet, number>): Record<SevenPlanet, boolean> {
  const out = {} as Record<SevenPlanet, boolean>
  for (const p of SEVEN_PLANETS) out[p] = !NATURAL_MALEFICS.has(p)
  out.Moon = norm360(longitudes.Moon - longitudes.Sun) < 180
  const sign = (p: SevenPlanet) => Math.floor(norm360(longitudes[p]) / 30)
  const companions = SEVEN_PLANETS.filter((p) => p !== "Mercury" && sign(p) === sign("Mercury"))
  const benefics = companions.filter((p) => out[p]).length
  const malefics = companions.length - benefics
  if (benefics !== malefics) out.Mercury = benefics > malefics
  else if (companions.length === 0) out.Mercury = true
  else {
    const nearest = companions.reduce((a, b) =>
      Math.abs(angleDiff(longitudes[b], longitudes.Mercury)) < Math.abs(angleDiff(longitudes[a], longitudes.Mercury)) ? b : a,
    )
    out.Mercury = out[nearest]
  }
  return out
}

/**
 * Paksha Bala from the Sun–Moon arc E (0–180°): benefics E / 3, malefics 60 − E / 3.
 * The Moon always takes E / 3, doubled (Raman); this doubling stands for her Cheshta Bala.
 */
export function pakshaBala(planet: SevenPlanet, sunLon: number, moonLon: number, benefic: boolean): number {
  const e = Math.abs(angleDiff(moonLon, sunLon))
  if (planet === "Moon") return (2 * e) / 3
  return benefic ? e / 3 : 60 - e / 3
}

const TRIBHAGA_DAY: SevenPlanet[] = ["Mercury", "Sun", "Saturn"]
const TRIBHAGA_NIGHT: SevenPlanet[] = ["Moon", "Venus", "Mars"]

/** Lord of the third of the day (sunrise–sunset) or night (sunset–next sunrise) containing the birth. */
export function tribhagaLord(birth: number, sunrise: number, sunset: number, nextSunrise: number): SevenPlanet {
  if (birth < sunset) return TRIBHAGA_DAY[Math.min(2, Math.floor((3 * (birth - sunrise)) / (sunset - sunrise)))]
  return TRIBHAGA_NIGHT[Math.min(2, Math.floor((3 * (birth - sunset)) / (nextSunrise - sunset)))]
}

/** Tribhaga Bala: 60 to the lord of the birth's third of day or night, and always 60 to Jupiter. */
export function tribhagaBala(planet: SevenPlanet, lord: SevenPlanet): number {
  return planet === "Jupiter" || planet === lord ? 60 : 0
}

/**
 * Reference day of the Ahargana used for the year (abda) and month (masa) lords, as a
 * Julian Day at 0h. This alignment reproduces B.V. Raman's Table I (174 days on the
 * 1951 base) and the lords in both worked examples (1918 and 1981); see the conventions doc.
 */
export const AHARGANA_EPOCH_JD = 2433837.5
const WEEKDAY_LORD: SevenPlanet[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
const EPOCH_FIRST_DAY_WEEKDAY = 3 // the day after the epoch (ahargana 1) is a Wednesday

/**
 * Lords of the 360-day year and 30-day month containing the day. With A days since the
 * epoch, the year index is ⌊A / 360⌋ and its lord is the weekday lord of day
 * 360 · index + 1 (each year advances the weekday by 3); months likewise with 30 days (by 2).
 */
export function abdaMasaLords(dayJulianDay: number): { abda: SevenPlanet; masa: SevenPlanet } {
  const a = Math.round(dayJulianDay - AHARGANA_EPOCH_JD)
  const mod7 = (n: number) => ((n % 7) + 7) % 7
  return {
    abda: WEEKDAY_LORD[mod7(EPOCH_FIRST_DAY_WEEKDAY + 3 * Math.floor(a / 360))],
    masa: WEEKDAY_LORD[mod7(EPOCH_FIRST_DAY_WEEKDAY + 2 * Math.floor(a / 30))],
  }
}

/** Planetary hours in descending order of orbital period (Chaldean order). */
const CHALDEAN: SevenPlanet[] = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon"]

/** Lord of the hora (60-minute hour counted from sunrise; the first is the day lord's). */
export function horaLord(birth: number, sunrise: number, dayLord: SevenPlanet): SevenPlanet {
  const n = Math.floor((birth - sunrise) / HOUR_MS)
  return CHALDEAN[(CHALDEAN.indexOf(dayLord) + n) % 7]
}

/** Kranti: declination of the planet's sayana longitude on the Surya Siddhanta ecliptic (obliquity 24°). */
export function kranti(tropicalLongitude: number): number {
  return Math.asin(Math.sin(24 * DEG) * Math.sin(tropicalLongitude * DEG)) / DEG
}

/**
 * Ayana Bala = (24 ± kranti) × 60 / 48: north kranti adds for the Sun, Mars, Jupiter and
 * Venus, south kranti adds for the Moon and Saturn, Mercury adds either. Doubled for the
 * Sun (Raman); the doubling stands for the Sun's Cheshta Bala.
 */
export function ayanaBala(planet: SevenPlanet, tropicalLongitude: number): number {
  const k = kranti(tropicalLongitude)
  const signed = planet === "Moon" || planet === "Saturn" ? -k : planet === "Mercury" ? Math.abs(k) : k
  const value = ((24 + signed) * 60) / 48
  return planet === "Sun" ? 2 * value : value
}

// ------------------------------------------------------------------------------------
// Cheshta Bala (motional strength)
// ------------------------------------------------------------------------------------

/**
 * Cheshta Bala for Mars–Saturn: cheshta kendra = seeghrochcha − ½(mean + true), reduced
 * to 0–180°, divided by 3. Mars, Jupiter, Saturn: mean = the planet's mean longitude,
 * seeghrochcha = mean Sun. Mercury, Venus: mean = mean Sun, seeghrochcha = the planet's
 * heliocentric mean longitude. All tropical (mean equinox of date); the average is taken
 * along the shorter arc. The Sun and Moon get 0 here (see Ayana and Paksha Bala).
 */
export function cheshtaBala(planet: SevenPlanet, trueTropical: number, centuriesTT: number): number {
  if (planet === "Sun" || planet === "Moon") return 0
  const own = meanLongitude(planet as MeanBody, centuriesTT)
  const sun = meanSunLongitude(centuriesTT)
  const inferior = planet === "Mercury" || planet === "Venus"
  const mean = inferior ? sun : own
  const seeghrochcha = inferior ? own : sun
  const average = norm360(mean + angleDiff(trueTropical, mean) / 2)
  return Math.abs(angleDiff(seeghrochcha, average)) / 3
}

// ------------------------------------------------------------------------------------
// Naisargika and Drik Bala
// ------------------------------------------------------------------------------------

/** Naisargika (natural) Bala: 60 × n / 7, Saturn 1 … Sun 7. */
export const NAISARGIKA: Record<SevenPlanet, number> = {
  Sun: 60,
  Moon: (60 * 6) / 7,
  Venus: (60 * 5) / 7,
  Jupiter: (60 * 4) / 7,
  Mercury: (60 * 3) / 7,
  Mars: (60 * 2) / 7,
  Saturn: 60 / 7,
}

/** Drik Bala: ¼ × (Σ aspects of benefics − Σ aspects of malefics) on the planet, special aspects included. */
export function drikBala(planet: SevenPlanet, longitudes: Record<SevenPlanet, number>, benefic: Record<SevenPlanet, boolean>): number {
  let sum = 0
  for (const a of SEVEN_PLANETS) {
    if (a === planet) continue
    const v = sphutaDrishti(a, longitudes[planet] - longitudes[a])
    sum += benefic[a] ? v : -v
  }
  return sum / 4
}

// ------------------------------------------------------------------------------------
// Totals
// ------------------------------------------------------------------------------------

/** BPHS minimum Shadbala, rupas. */
export const REQUIRED_RUPAS: Record<SevenPlanet, number> = {
  Sun: 6.5,
  Moon: 6,
  Mars: 5,
  Mercury: 7,
  Jupiter: 6.5,
  Venus: 5.5,
  Saturn: 5,
}

const WAR_PLANETS: SevenPlanet[] = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]

/** Pairs of Mars–Saturn within 1° of longitude. */
export function planetaryWars(longitudes: Record<SevenPlanet, number>): [SevenPlanet, SevenPlanet][] {
  const out: [SevenPlanet, SevenPlanet][] = []
  for (let i = 0; i < WAR_PLANETS.length; i++)
    for (let j = i + 1; j < WAR_PLANETS.length; j++)
      if (Math.abs(angleDiff(longitudes[WAR_PLANETS[i]], longitudes[WAR_PLANETS[j]])) < 1) out.push([WAR_PLANETS[i], WAR_PLANETS[j]])
  return out
}

export function computeShadbala(input: ShadbalaInput): Shadbala {
  const lon = input.longitudes
  const benefic = beneficMap(lon)
  const tribhaga = tribhagaLord(input.birth, input.sunrise, input.sunset, input.nextSunrise)
  const { abda, masa } = abdaMasaLords(input.dayJulianDay)
  const hora = horaLord(input.birth, input.sunrise, input.dayLord)

  const planets = {} as Record<SevenPlanet, PlanetShadbala>
  for (const p of SEVEN_PLANETS) {
    const sthanaParts = {
      uchcha: uchchaBala(p, lon[p]),
      saptavargaja: saptavargajaBala(p, lon),
      ojayugma: ojayugmaBala(p, lon[p]),
      kendradi: kendradiBala(lon[p], input.ascendant),
      drekkana: drekkanaBala(p, lon[p]),
    }
    const sthana: SthanaBala = { ...sthanaParts, total: sum(Object.values(sthanaParts)) }
    const kalaParts = {
      nathonnatha: nathonnathaBala(p, input.sunHourAngle),
      paksha: pakshaBala(p, lon.Sun, lon.Moon, benefic[p]),
      tribhaga: tribhagaBala(p, tribhaga),
      abda: p === abda ? 15 : 0,
      masa: p === masa ? 30 : 0,
      vara: p === input.dayLord ? 45 : 0,
      hora: p === hora ? 60 : 0,
      ayana: ayanaBala(p, input.tropicalLongitudes[p]),
      yuddha: 0,
    }
    const kala: KalaBala = { ...kalaParts, total: sum(Object.values(kalaParts)) }
    const dig = digBala(p, lon[p], input.madhya)
    const cheshta = cheshtaBala(p, input.tropicalLongitudes[p], input.centuriesTT)
    const naisargika = NAISARGIKA[p]
    const drik = drikBala(p, lon, benefic)
    const total = sthana.total + dig + kala.total + cheshta + naisargika + drik
    const rupas = total / 60
    planets[p] = { sthana, dig, kala, cheshta, naisargika, drik, total, rupas, required: REQUIRED_RUPAS[p], ratio: rupas / REQUIRED_RUPAS[p] }
  }
  return { planets, benefic, planetaryWars: planetaryWars(lon) }
}

// ------------------------------------------------------------------------------------
// Bhava Bala
// ------------------------------------------------------------------------------------

export type SignNature = "nara" | "jalachara" | "keeta" | "chatushpada"

/**
 * Nature of the sign at a longitude: nara (human) Gemini, Virgo, Libra, Aquarius,
 * Sagittarius 0–15°; jalachara (watery) Cancer, Pisces, Capricorn 15–30°; keeta
 * (insect) Scorpio; chatushpada (quadruped) Aries, Taurus, Leo, Sagittarius 15–30°,
 * Capricorn 0–15°.
 */
export function signNature(longitude: number): SignNature {
  const lon = norm360(longitude)
  const sign = Math.floor(lon / 30)
  const firstHalf = lon % 30 < 15
  if ([2, 5, 6, 10].includes(sign) || (sign === 8 && firstHalf)) return "nara"
  if ([3, 11].includes(sign) || (sign === 9 && !firstHalf)) return "jalachara"
  if (sign === 7) return "keeta"
  return "chatushpada"
}

const STRONG_BHAVA: Record<SignNature, number> = { nara: 1, jalachara: 4, keeta: 7, chatushpada: 10 }

/** Bhava Dig Bala: 60 in the bhava where the madhya's sign nature is strong, 10 less per bhava away (0 opposite). */
export function bhavaDigBala(bhava: number, madhyaLongitude: number): number {
  const away = Math.abs(bhava - STRONG_BHAVA[signNature(madhyaLongitude)]) % 12
  return (6 - Math.min(away, 12 - away)) * 10
}

/**
 * Bhava Drishti Bala on a bhava madhya: Σ of benefic aspects − Σ of malefic aspects
 * (special aspects included), each taken at ¼ except Jupiter's and Mercury's, which count in full.
 */
export function bhavaDrishtiBala(madhyaLongitude: number, longitudes: Record<SevenPlanet, number>, benefic: Record<SevenPlanet, boolean>): number {
  let total = 0
  for (const a of SEVEN_PLANETS) {
    const v = sphutaDrishti(a, madhyaLongitude - longitudes[a]) * (a === "Jupiter" || a === "Mercury" ? 1 : 0.25)
    total += benefic[a] ? v : -v
  }
  return total
}

export function computeBhavaBala(input: ShadbalaInput, shadbala: Shadbala): BhavaStrength[] {
  return input.madhya.map((m, i) => {
    const bhava = i + 1
    const sign = Math.floor(norm360(m) / 30)
    const lord = SIGNS[sign].lord
    const adhipati = shadbala.planets[lord].total
    const dig = bhavaDigBala(bhava, m)
    const drishti = bhavaDrishtiBala(m, input.longitudes, shadbala.benefic)
    const total = adhipati + dig + drishti
    return { bhava, sign, lord, adhipati, dig, drishti, total, rupas: total / 60 }
  })
}

function sum(values: number[]): number {
  return values.reduce((a, b) => a + b, 0)
}
