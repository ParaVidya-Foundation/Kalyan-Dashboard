/**
 * Traditional utilities that need only signs and nakshatras: Arudha padas, Tarabala and
 * Chandrabala. Pure arithmetic, no ephemeris: safe to import in client code.
 *
 * Sources (chapter.sloka):
 * - Arudha padas: Brihat Parashara Hora Shastra, tr. R. Santhanam, ch. 29 (Bhava padas) and
 *   ch. 30 (Upapada).
 * - Tarabala: Narada Purana, tr. G. V. Tagare, Purva-bhaga 56.21 (Candra-tara-bala), v. 286–287.
 * - Chandrabala: Narada Purana 56.20 (Gocara), v. 272.
 */
import { NAKSHATRAS, SIGNS, type PlanetId } from "./constants"
import { houseFrom } from "./math"

// ---------------------------------------------------------------- Arudha padas

/** Pada names in house order (BPHS 29.1–3); the 12th pada is also the Upapada (BPHS 30). */
export const PADA_NAMES = [
  "Arudha Lagna",
  "Dhana pada",
  "Vikrama pada",
  "Matri pada",
  "Mantra pada",
  "Roga pada",
  "Dara pada",
  "Marana pada",
  "Pitri pada",
  "Karma pada",
  "Labha pada",
  "Vyaya pada (Upapada)",
] as const

export interface ArudhaPada {
  /** House the pada belongs to (1 = Lagna). */
  house: number
  /** "A1" … "A12" (A12 is the Upapada). */
  label: string
  name: (typeof PADA_NAMES)[number]
  /** Sign of the pada (0 = Aries). */
  sign: number
  signName: string
  /** House of the pada counted from the Lagna. */
  houseFromLagna: number
  /** Lord used: the sign lord of the house (Mars for Scorpio, Saturn for Aquarius). */
  lord: PlanetId
  /** Set when the BPHS 29.4–5 exception moved the pada. */
  exception: "same-house" | "seventh-house" | null
}

/**
 * Bhava padas (BPHS 29.1–5): count from the house to its lord, then the same number of signs
 * from the lord. If that lands in the house itself, the pada is the 10th from it; if in the 7th
 * from the house, the pada is the 4th from the house. Scorpio and Aquarius use their sign lords
 * Mars and Saturn (the text does not say how to treat a second lord for houses: K22).
 */
export function arudhaPadas(ascSign: number, planetSigns: Readonly<Record<PlanetId, number>>): ArudhaPada[] {
  return PADA_NAMES.map((name, i) => {
    const houseSign = (ascSign + i) % 12
    const lord = SIGNS[houseSign].lord
    const count = houseFrom(houseSign, planetSigns[lord]) // 1..12
    let sign = (planetSigns[lord] + count - 1) % 12
    let exception: ArudhaPada["exception"] = null
    const fromHouse = houseFrom(houseSign, sign)
    if (fromHouse === 1) {
      sign = (houseSign + 9) % 12
      exception = "same-house"
    } else if (fromHouse === 7) {
      sign = (houseSign + 3) % 12
      exception = "seventh-house"
    }
    return {
      house: i + 1,
      label: `A${i + 1}`,
      name,
      sign,
      signName: SIGNS[sign].name,
      houseFromLagna: houseFrom(ascSign, sign),
      lord,
      exception,
    }
  })
}

// ---------------------------------------------------------------- Tarabala

/** The nine taras in counting order (names as in common use; not from the cited text). */
export const TARA_NAMES = ["Janma", "Sampat", "Vipat", "Kshema", "Pratyari", "Sadhaka", "Vadha", "Mitra", "Atimitra"] as const

export interface Tarabala {
  /** Count from the birth nakshatra to the day's nakshatra, inclusive (1–27). */
  count: number
  /** Tara 1–9 within its round of nine. */
  tara: number
  name: (typeof TARA_NAMES)[number]
  /** Round of nine (1–3). */
  round: number
  /** Not the 1st, 3rd, 5th or 7th tara (Narada Purana 56.21.286). */
  favourable: boolean
}

/**
 * Tarabala of a day for a person (nakshatra indexes 0–26). Narada Purana 56.21.286: the birth
 * asterism and the 3rd, 5th and 7th from it do not give good results. Applying this to every
 * round of nine (10th, 12th, 14th, 16th, … as well) is the common reading, not stated in the
 * verse (K21).
 */
export function tarabala(birthNakshatra: number, dayNakshatra: number): Tarabala {
  const count = ((dayNakshatra - birthNakshatra + 27) % 27) + 1
  const tara = ((count - 1) % 9) + 1
  return {
    count,
    tara,
    name: TARA_NAMES[tara - 1],
    round: Math.floor((count - 1) / 9) + 1,
    favourable: ![1, 3, 5, 7].includes(tara),
  }
}

// ---------------------------------------------------------------- Chandrabala

/** Houses from the natal Moon in which the transiting Moon is favourable (Narada Purana 56.20.272). */
export const CHANDRABALA_HOUSES = [1, 3, 6, 7, 10, 11] as const

export interface Chandrabala {
  /** House of the transiting Moon from the natal Moon sign. */
  house: number
  favourable: boolean
  /** Planets in the vedha house that obstruct it (Mercury exempt); see predictive.ts `VEDHA`. */
  obstructedBy: PlanetId[]
}

export function chandrabala(natalMoonSign: number, transitMoonSign: number, obstructedBy: PlanetId[] = []): Chandrabala {
  const house = houseFrom(natalMoonSign, transitMoonSign)
  const good = (CHANDRABALA_HOUSES as readonly number[]).includes(house)
  return { house, favourable: good && obstructedBy.length === 0, obstructedBy: good ? obstructedBy : [] }
}

/** Nakshatra name helper for reports. */
export const nakshatraName = (index: number) => NAKSHATRAS[index].name
