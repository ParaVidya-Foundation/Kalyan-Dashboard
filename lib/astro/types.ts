import type { AyanamsaId } from "./ayanamsa"
import type { ArudhaPada } from "./traditional"
import type { Ashtakavarga } from "./ashtakavarga"
import type { PlanetId, SevenPlanet } from "./constants"
import type { DashaPeriod, DashaYearId } from "./dasha"
import type { NodeType, SunriseMode } from "./ephemeris"
import type { BhavaChalit } from "./houses"
import type { BhavaStrength, Shadbala } from "./shadbala"

export type Dignity = "exalted" | "debilitated" | "moolatrikona" | "own" | "friend" | "neutral" | "enemy"

export interface BirthPlace {
  name: string
  latitude: number
  longitude: number
  /** IANA time zone, e.g. "Asia/Kolkata". */
  timezone: string
  country?: string
}

export interface BirthInput {
  name: string
  gender: "male" | "female" | "other"
  /** Local civil date, YYYY-MM-DD. */
  date: string
  /** Local civil time, HH:mm or HH:mm:ss (24h). */
  time: string
  place: BirthPlace
  /** Optional fixed UTC offset in minutes; overrides the time-zone database when given. */
  utcOffsetMinutes?: number
}

export interface ChartOptions {
  ayanamsa?: AyanamsaId
  nodeType?: NodeType
  /** Definition of sunrise for the panchang, weekday and Gulika/Mandi. */
  sunrise?: SunriseMode
  /** Length of a dasha year for every dasha (default "julian", 365.25 days). */
  dashaYear?: DashaYearId
}

export interface PointPosition {
  /** Sidereal longitude [0, 360). */
  longitude: number
  sign: number
  signName: string
  degree: number
  nakshatra: string
  nakshatraIndex: number
  pada: number
  nakshatraLord: PlanetId
}

export interface PlanetPosition extends PointPosition {
  id: PlanetId
  abbr: string
  latitude: number
  speed: number
  retrograde: boolean
  house: number
  signLord: SevenPlanet
  dignity: Dignity
  combust: boolean
}

export interface House {
  house: number
  sign: number
  signName: string
  lord: SevenPlanet
  lordHouse: number
  planets: PlanetId[]
}

export interface VargaChart {
  division: number
  name: string
  ascendantSign: number
  planets: Record<PlanetId, number>
}

/** When a Panchang limb began and ends (ISO UTC). Engine 1.7.0+; absent in older saved charts. */
export interface LimbSpan {
  start?: string
  end?: string
}

export interface Panchang {
  vara: { index: number; name: string; lord: SevenPlanet }
  tithi: { index: number; name: string; paksha: "Shukla" | "Krishna"; elapsed: number } & LimbSpan
  nakshatra: { index: number; name: string; pada: number; lord: PlanetId; elapsed: number } & LimbSpan
  yoga: { index: number; name: string } & LimbSpan
  karana: { index: number; name: string } & LimbSpan
  sunrise: string | null
  sunset: string | null
}

export interface Aspect {
  from: PlanetId
  /** House aspected, counted from the aspecting planet (3, 4, 5, 7, 8, 9, 10). */
  distance: number
  toHouse: number
  toSign: number
  planets: PlanetId[]
}

export interface Yoga {
  name: string
  category: "raja" | "dhana" | "mahapurusha" | "lunar" | "solar" | "dosha" | "other"
  present: boolean
  description: string
  planets: PlanetId[]
  /** Stable identifier (engine 1.6.0+). Charts saved earlier lack this and the fields below. */
  id?: string
  /** The rule exactly as the engine applies it. */
  rule?: string
  /** Classical source, e.g. "Phaladeepika 6.14"; null when no text was checked. */
  source?: string | null
  /** checked: rule taken from the cited text and tested; requires-validation: no source checked or the engine had to choose a reading. */
  status?: "checked" | "requires-validation"
  /** Facts from this chart that decided the result. */
  evidence?: string[]
  /** Why the yoga is cancelled, when its basic condition holds but a stated cancellation applies. */
  cancellation?: string | null
}

export interface Upagraha {
  name: string
  position: PointPosition
  house: number
}

export interface ChartWarning {
  code: "historical-india-time" | "polar-latitude" | "strength-unavailable"
  message: string
}

export interface BirthChart {
  version: 1
  input: BirthInput
  meta: {
    utc: string
    utcOffsetMinutes: number
    julianDayUT: number
    ayanamsa: AyanamsaId
    ayanamsaName: string
    ayanamsaValue: number
    nodeType: NodeType
    /** Absent in charts calculated before engine 1.1.0, which always used "upper-limb-refracted". */
    sunrise?: SunriseMode
    /** Dasha year used for every dasha. Absent before engine 1.4.0, which always used "julian" (365.25 days). */
    dashaYear?: DashaYearId
    houseSystem: "whole-sign"
    engine: string
    generatedAt: string
    /** Conditions that make part of the result uncertain. Absent when there are none. */
    warnings?: ChartWarning[]
  }
  ascendant: PointPosition
  midheaven: PointPosition
  planets: PlanetPosition[]
  houses: House[]
  /** Sripati bhavas (cusps and centres) and each planet's bhava. Absent before engine 1.2.0. */
  bhavaChalit?: BhavaChalit
  /**
   * Shadbala of the seven planets and Bhava Bala of the twelve Sripati bhavas, virupas.
   * Absent before engine 1.3.0, and when the Sun does not both rise and set on the birth
   * day (polar day or night), because Kala Bala needs the day and night (see meta.warnings).
   */
  strength?: { shadbala: Shadbala; bhavaBala: BhavaStrength[] }
  vargas: Record<string, VargaChart>
  panchang: Panchang
  dashas: {
    vimshottari: { balanceYears: number; periods: DashaPeriod[] }
    yogini: { balanceYears: number; periods: DashaPeriod[] }
    chara: { direction: "forward" | "reverse"; periods: DashaPeriod[] }
  }
  ashtakavarga: Ashtakavarga
  aspects: Aspect[]
  yogas: Yoga[]
  upagrahas: Upagraha[]
  manglik: { fromLagna: boolean; fromMoon: boolean; fromVenus: boolean; marsHouse: number }
  /** Bhava padas A1–A12 (BPHS 29–30). Engine 1.7.0+; absent in older saved charts. */
  arudhas?: ArudhaPada[]
}
