import type { AyanamsaId } from "./ayanamsa"
import type { Ashtakavarga } from "./ashtakavarga"
import type { PlanetId, SevenPlanet } from "./constants"
import type { DashaPeriod } from "./dasha"
import type { NodeType } from "./ephemeris"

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

export interface Panchang {
  vara: { index: number; name: string; lord: SevenPlanet }
  tithi: { index: number; name: string; paksha: "Shukla" | "Krishna"; elapsed: number }
  nakshatra: { index: number; name: string; pada: number; lord: PlanetId; elapsed: number }
  yoga: { index: number; name: string }
  karana: { index: number; name: string }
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
}

export interface Upagraha {
  name: string
  position: PointPosition
  house: number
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
    houseSystem: "whole-sign"
    engine: string
    generatedAt: string
  }
  ascendant: PointPosition
  midheaven: PointPosition
  planets: PlanetPosition[]
  houses: House[]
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
}
