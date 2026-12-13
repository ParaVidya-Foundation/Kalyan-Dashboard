/**
 * Static Vedic astrology reference data.
 * Sign indices are 0-based (0 = Aries … 11 = Pisces).
 */

export const PLANET_IDS = [
  "Sun",
  "Moon",
  "Mars",
  "Mercury",
  "Jupiter",
  "Venus",
  "Saturn",
  "Rahu",
  "Ketu",
] as const

export type PlanetId = (typeof PLANET_IDS)[number]
/** The seven visible grahas (no nodes). */
export type SevenPlanet = Exclude<PlanetId, "Rahu" | "Ketu">
export const SEVEN_PLANETS: SevenPlanet[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]

export const PLANET_ABBR: Record<PlanetId, string> = {
  Sun: "Su",
  Moon: "Mo",
  Mars: "Ma",
  Mercury: "Me",
  Jupiter: "Ju",
  Venus: "Ve",
  Saturn: "Sa",
  Rahu: "Ra",
  Ketu: "Ke",
}

export const PLANET_SANSKRIT: Record<PlanetId, string> = {
  Sun: "Surya",
  Moon: "Chandra",
  Mars: "Mangala",
  Mercury: "Budha",
  Jupiter: "Guru",
  Venus: "Shukra",
  Saturn: "Shani",
  Rahu: "Rahu",
  Ketu: "Ketu",
}

export type Modality = "movable" | "fixed" | "dual"
export type Element = "fire" | "earth" | "air" | "water"

export interface SignInfo {
  index: number
  name: string
  sanskrit: string
  abbr: string
  lord: SevenPlanet
  modality: Modality
  element: Element
  /** Odd (masculine) signs: Aries, Gemini, Leo … */
  odd: boolean
}

const SIGN_NAMES = [
  ["Aries", "Mesha", "Ar", "Mars"],
  ["Taurus", "Vrishabha", "Ta", "Venus"],
  ["Gemini", "Mithuna", "Ge", "Mercury"],
  ["Cancer", "Karka", "Cn", "Moon"],
  ["Leo", "Simha", "Le", "Sun"],
  ["Virgo", "Kanya", "Vi", "Mercury"],
  ["Libra", "Tula", "Li", "Venus"],
  ["Scorpio", "Vrishchika", "Sc", "Mars"],
  ["Sagittarius", "Dhanu", "Sg", "Jupiter"],
  ["Capricorn", "Makara", "Cp", "Saturn"],
  ["Aquarius", "Kumbha", "Aq", "Saturn"],
  ["Pisces", "Meena", "Pi", "Jupiter"],
] as const

const MODALITIES: Modality[] = ["movable", "fixed", "dual"]
const ELEMENTS: Element[] = ["fire", "earth", "air", "water"]

export const SIGNS: SignInfo[] = SIGN_NAMES.map(([name, sanskrit, abbr, lord], index) => ({
  index,
  name,
  sanskrit,
  abbr,
  lord: lord as SevenPlanet,
  modality: MODALITIES[index % 3],
  element: ELEMENTS[index % 4],
  odd: index % 2 === 0,
}))

export const NAKSHATRA_SPAN = 360 / 27 // 13°20'
export const PADA_SPAN = NAKSHATRA_SPAN / 4 // 3°20'

export type Gana = "Deva" | "Manushya" | "Rakshasa"
export type Yoni =
  | "Horse"
  | "Elephant"
  | "Sheep"
  | "Serpent"
  | "Dog"
  | "Cat"
  | "Rat"
  | "Cow"
  | "Buffalo"
  | "Tiger"
  | "Deer"
  | "Monkey"
  | "Mongoose"
  | "Lion"

export interface NakshatraInfo {
  index: number
  name: string
  lord: PlanetId
  deity: string
  gana: Gana
  yoni: Yoni
  /** 0 = Aadi (Vata), 1 = Madhya (Pitta), 2 = Antya (Kapha) */
  nadi: 0 | 1 | 2
}

/** Vimshottari lord sequence, repeating every 9 nakshatras starting at Ashwini. */
export const VIMSHOTTARI_ORDER: PlanetId[] = ["Ketu", "Venus", "Sun", "Moon", "Mars", "Rahu", "Jupiter", "Saturn", "Mercury"]

export const VIMSHOTTARI_YEARS: Record<PlanetId, number> = {
  Ketu: 7,
  Venus: 20,
  Sun: 6,
  Moon: 10,
  Mars: 7,
  Rahu: 18,
  Jupiter: 16,
  Saturn: 19,
  Mercury: 17,
}

const NAK_DATA: [string, string, Gana, Yoni][] = [
  ["Ashwini", "Ashwini Kumaras", "Deva", "Horse"],
  ["Bharani", "Yama", "Manushya", "Elephant"],
  ["Krittika", "Agni", "Rakshasa", "Sheep"],
  ["Rohini", "Brahma", "Manushya", "Serpent"],
  ["Mrigashira", "Soma", "Deva", "Serpent"],
  ["Ardra", "Rudra", "Manushya", "Dog"],
  ["Punarvasu", "Aditi", "Deva", "Cat"],
  ["Pushya", "Brihaspati", "Deva", "Sheep"],
  ["Ashlesha", "Nagas", "Rakshasa", "Cat"],
  ["Magha", "Pitris", "Rakshasa", "Rat"],
  ["Purva Phalguni", "Bhaga", "Manushya", "Rat"],
  ["Uttara Phalguni", "Aryaman", "Manushya", "Cow"],
  ["Hasta", "Savitar", "Deva", "Buffalo"],
  ["Chitra", "Vishvakarma", "Rakshasa", "Tiger"],
  ["Swati", "Vayu", "Deva", "Buffalo"],
  ["Vishakha", "Indra-Agni", "Rakshasa", "Tiger"],
  ["Anuradha", "Mitra", "Deva", "Deer"],
  ["Jyeshtha", "Indra", "Rakshasa", "Deer"],
  ["Mula", "Nirriti", "Rakshasa", "Dog"],
  ["Purva Ashadha", "Apas", "Manushya", "Monkey"],
  ["Uttara Ashadha", "Vishvedevas", "Manushya", "Mongoose"],
  ["Shravana", "Vishnu", "Deva", "Monkey"],
  ["Dhanishta", "Vasus", "Rakshasa", "Lion"],
  ["Shatabhisha", "Varuna", "Rakshasa", "Horse"],
  ["Purva Bhadrapada", "Aja Ekapada", "Manushya", "Lion"],
  ["Uttara Bhadrapada", "Ahir Budhnya", "Manushya", "Cow"],
  ["Revati", "Pushan", "Deva", "Elephant"],
]

const NADI_PATTERN: (0 | 1 | 2)[] = [0, 1, 2, 2, 1, 0]

export const NAKSHATRAS: NakshatraInfo[] = NAK_DATA.map(([name, deity, gana, yoni], index) => ({
  index,
  name,
  deity,
  gana,
  yoni,
  lord: VIMSHOTTARI_ORDER[index % 9],
  nadi: NADI_PATTERN[index % 6],
}))

/**
 * Exaltation sign index and exact (deepest) degree within that sign. Debilitation is the
 * opposite sign. The whole sign counts as exalted except where
 * {@link EXALTATION_RANGE_END} limits it.
 */
export const EXALTATION: Record<PlanetId, { sign: number; degree: number }> = {
  Sun: { sign: 0, degree: 10 },
  Moon: { sign: 1, degree: 3 },
  Mars: { sign: 9, degree: 28 },
  Mercury: { sign: 5, degree: 15 },
  Jupiter: { sign: 3, degree: 5 },
  Venus: { sign: 11, degree: 27 },
  Saturn: { sign: 6, degree: 20 },
  Rahu: { sign: 1, degree: 20 },
  Ketu: { sign: 7, degree: 20 },
}

/**
 * Where the exaltation sign also holds the moolatrikona (and own sign), BPHS limits the
 * exalted portion: Moon exalted in Taurus 0–3° (moolatrikona after); Mercury exalted in
 * Virgo 0–15° (moolatrikona 15–20°, own sign 20–30°). Value: end of the exalted range, [0, end).
 */
export const EXALTATION_RANGE_END: Partial<Record<PlanetId, number>> = {
  Moon: 3,
  Mercury: 15,
}

/** Moolatrikona sign and degree range [from, to). */
export const MOOLATRIKONA: Partial<Record<PlanetId, { sign: number; from: number; to: number }>> = {
  Sun: { sign: 4, from: 0, to: 20 },
  Moon: { sign: 1, from: 3, to: 30 },
  Mars: { sign: 0, from: 0, to: 12 },
  Mercury: { sign: 5, from: 15, to: 20 },
  Jupiter: { sign: 8, from: 0, to: 10 },
  Venus: { sign: 6, from: 0, to: 15 },
  Saturn: { sign: 10, from: 0, to: 20 },
}

export type Relation = "friend" | "neutral" | "enemy"

/** Naisargika (natural) relationships, Brihat Parashara Hora Shastra. */
export const NATURAL_RELATIONS: Record<PlanetId, Record<SevenPlanet, Relation>> = {
  Sun: { Sun: "friend", Moon: "friend", Mars: "friend", Mercury: "neutral", Jupiter: "friend", Venus: "enemy", Saturn: "enemy" },
  Moon: { Sun: "friend", Moon: "friend", Mars: "neutral", Mercury: "friend", Jupiter: "neutral", Venus: "neutral", Saturn: "neutral" },
  Mars: { Sun: "friend", Moon: "friend", Mars: "friend", Mercury: "enemy", Jupiter: "friend", Venus: "neutral", Saturn: "neutral" },
  Mercury: { Sun: "friend", Moon: "enemy", Mars: "neutral", Mercury: "friend", Jupiter: "neutral", Venus: "friend", Saturn: "neutral" },
  Jupiter: { Sun: "friend", Moon: "friend", Mars: "friend", Mercury: "enemy", Jupiter: "friend", Venus: "enemy", Saturn: "neutral" },
  Venus: { Sun: "enemy", Moon: "enemy", Mars: "neutral", Mercury: "friend", Jupiter: "neutral", Venus: "friend", Saturn: "friend" },
  Saturn: { Sun: "enemy", Moon: "enemy", Mars: "enemy", Mercury: "friend", Jupiter: "neutral", Venus: "friend", Saturn: "friend" },
  Rahu: { Sun: "enemy", Moon: "enemy", Mars: "enemy", Mercury: "friend", Jupiter: "neutral", Venus: "friend", Saturn: "friend" },
  Ketu: { Sun: "enemy", Moon: "enemy", Mars: "enemy", Mercury: "friend", Jupiter: "neutral", Venus: "friend", Saturn: "friend" },
}

/** Combustion orbs from the Sun in degrees: [direct, retrograde]. */
export const COMBUSTION_ORB: Partial<Record<PlanetId, [number, number]>> = {
  Moon: [12, 12],
  Mars: [17, 17],
  Mercury: [14, 12],
  Jupiter: [11, 11],
  Venus: [10, 8],
  Saturn: [15, 15],
}

export const NATURAL_BENEFICS: PlanetId[] = ["Jupiter", "Venus", "Mercury", "Moon"]

export const TITHI_NAMES = [
  "Pratipada",
  "Dwitiya",
  "Tritiya",
  "Chaturthi",
  "Panchami",
  "Shashthi",
  "Saptami",
  "Ashtami",
  "Navami",
  "Dashami",
  "Ekadashi",
  "Dwadashi",
  "Trayodashi",
  "Chaturdashi",
]

export const YOGA_NAMES = [
  "Vishkambha",
  "Priti",
  "Ayushman",
  "Saubhagya",
  "Shobhana",
  "Atiganda",
  "Sukarma",
  "Dhriti",
  "Shula",
  "Ganda",
  "Vriddhi",
  "Dhruva",
  "Vyaghata",
  "Harshana",
  "Vajra",
  "Siddhi",
  "Vyatipata",
  "Variyan",
  "Parigha",
  "Shiva",
  "Siddha",
  "Sadhya",
  "Shubha",
  "Shukla",
  "Brahma",
  "Indra",
  "Vaidhriti",
]

export const MOVABLE_KARANAS = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"]

/** Tithi 0–29 counted from the new Moon. */
export function tithiName(index: number): { name: string; paksha: "Shukla" | "Krishna" } {
  const paksha = index < 15 ? "Shukla" : "Krishna"
  const day = index % 15
  return { name: day === 14 ? (paksha === "Shukla" ? "Purnima" : "Amavasya") : TITHI_NAMES[day], paksha }
}

/** Karana 0–59 counted from the new Moon. */
export const karanaName = (index: number) =>
  index === 0 ? "Kimstughna" : index >= 57 ? ["Shakuni", "Chatushpada", "Naga"][index - 57] : MOVABLE_KARANAS[(index - 1) % 7]

export const WEEKDAY_LORDS: SevenPlanet[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
export const WEEKDAY_NAMES = ["Ravivara", "Somavara", "Mangalavara", "Budhavara", "Guruvara", "Shukravara", "Shanivara"]
