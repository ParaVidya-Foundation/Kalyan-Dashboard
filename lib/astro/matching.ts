/**
 * Ashtakoota Guna Milan (36-point compatibility) from the Moon positions of
 * the two charts, following the conventions used by most North Indian software.
 */
import { NAKSHATRAS, NATURAL_RELATIONS, SIGNS, type Gana, type SevenPlanet, type Yoni } from "./constants"
import { norm360 } from "./math"

export interface MoonPlacement {
  /** Sidereal Moon longitude. */
  moonLon: number
}

export interface KootaResult {
  name: string
  score: number
  max: number
  boy: string
  girl: string
  description: string
}

export interface MatchResult {
  total: number
  max: 36
  kootas: KootaResult[]
  verdict: string
  doshas: { nadi: boolean; bhakoot: boolean; gana: boolean }
  /** South Indian checks, reported beside the 36 points and not added to them (engine 1.7.0+). */
  southIndian?: SouthKoota[]
  /** Exceptions and remarks that do not change the score (engine 1.7.0+). */
  notes?: string[]
}

export interface SouthKoota {
  id: "mahendra" | "stree-deergha" | "rajju" | "vedha"
  name: string
  agrees: boolean
  detail: string
  rule: string
  source: string | null
  status: "checked" | "requires-validation"
}

/** Inclusive count from one nakshatra (0–26) to another, 1–27. */
const countStars = (from: number, to: number) => ((to - from + 27) % 27) + 1

/** Rajju groups by nakshatra index 0–26 (foot, waist, stomach, neck, head), in the common South Indian layout. */
const RAJJU = ["Pada (foot)", "Kati (waist)", "Nabhi (stomach)", "Kantha (neck)", "Siro (head)"] as const
const RAJJU_OF = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0]

/**
 * Mahendra, Stree Deergha, Rajju and Vedha from the two birth nakshatras (indexes 0–26).
 * Counts run from the girl's nakshatra to the boy's.
 */
export function southIndianKootas(boyNak: number, girlNak: number): SouthKoota[] {
  const c = countStars(girlNak, boyNak)
  const grade = c <= 9 ? "first nine: highly inauspicious" : c <= 18 ? "second nine: middling" : "third nine: excellent"
  const sum = boyNak + 1 + girlNak + 1
  const vedha = [19, 28, 37].includes(sum)
  return [
    {
      id: "mahendra",
      name: "Mahendra",
      agrees: [4, 7, 10, 13, 16, 19, 22, 25].includes(c),
      detail: `Boy's nakshatra is ${c} from the girl's`,
      rule: "The boy's nakshatra is the 4th, 7th, 10th, 13th, 16th, 19th, 22nd or 25th from the girl's",
      source: null,
      status: "requires-validation",
    },
    {
      id: "stree-deergha",
      name: "Stree Deergha",
      agrees: c > 9,
      detail: `Boy's nakshatra is ${c} from the girl's (${grade})`,
      rule: "Count from the girl's nakshatra to the boy's: within the first nine highly inauspicious, the second nine middling, the third nine excellent. Agrees when beyond nine (other software uses 7, 13 or 15)",
      source: "Narada Purana 56.34.498–499",
      status: "checked",
    },
    {
      id: "rajju",
      name: "Rajju",
      agrees: RAJJU_OF[boyNak] !== RAJJU_OF[girlNak],
      detail: `Boy: ${RAJJU[RAJJU_OF[boyNak]]}; girl: ${RAJJU[RAJJU_OF[girlNak]]}`,
      rule: "The two nakshatras must not belong to the same of the five rajjus (foot, waist, stomach, neck, head). The ascending/descending refinement is not applied",
      source: null,
      status: "requires-validation",
    },
    {
      id: "vedha",
      name: "Vedha",
      agrees: !vedha,
      detail: vedha ? `${NAKSHATRAS[boyNak].name} and ${NAKSHATRAS[girlNak].name} obstruct each other` : "No vedha between the nakshatras",
      rule: "Pairs that obstruct each other: nakshatra numbers (1–27) summing to 19, 28 or 37 (Ashwini–Jyeshtha, Bharani–Anuradha, …, Mrigashira–Chitra–Dhanishta, Magha–Revati)",
      source: null,
      status: "requires-validation",
    },
  ]
}

const VARNA = ["Kshatriya", "Vaishya", "Shudra", "Brahmin"] as const
// Fire → Kshatriya, Earth → Vaishya, Air → Shudra, Water → Brahmin.
const VARNA_RANK: Record<(typeof VARNA)[number], number> = { Brahmin: 4, Kshatriya: 3, Vaishya: 2, Shudra: 1 }

type Vashya = "Chatushpada" | "Manava" | "Jalachara" | "Vanachara" | "Keeta"

function vashyaOf(lon: number): Vashya {
  const sign = Math.floor(norm360(lon) / 30)
  const deg = norm360(lon) % 30
  switch (sign) {
    case 0:
    case 1:
      return "Chatushpada"
    case 2:
    case 5:
    case 6:
    case 10:
      return "Manava"
    case 3:
    case 11:
      return "Jalachara"
    case 4:
      return "Vanachara"
    case 7:
      return "Keeta"
    case 8:
      return deg < 15 ? "Manava" : "Chatushpada"
    case 9:
      return deg < 15 ? "Chatushpada" : "Jalachara"
    default:
      return "Manava"
  }
}

const VASHYA_ORDER: Vashya[] = ["Chatushpada", "Manava", "Jalachara", "Vanachara", "Keeta"]
// Rows: boy, columns: girl.
const VASHYA_SCORE = [
  [2, 1, 1, 0.5, 1],
  [1, 2, 0.5, 0, 1],
  [1, 0.5, 2, 1, 1],
  [0.5, 0, 1, 2, 0],
  [1, 1, 1, 0, 2],
]

export const YONI_ORDER: Yoni[] = ["Horse", "Elephant", "Sheep", "Serpent", "Dog", "Cat", "Rat", "Cow", "Buffalo", "Tiger", "Deer", "Monkey", "Mongoose", "Lion"]
export const YONI_SCORE = [
  [4, 2, 2, 3, 2, 2, 2, 1, 0, 1, 3, 3, 2, 1],
  [2, 4, 3, 3, 2, 2, 2, 2, 3, 1, 2, 3, 2, 0],
  [2, 3, 4, 2, 1, 2, 1, 3, 3, 1, 2, 0, 3, 1],
  [3, 3, 2, 4, 2, 1, 1, 1, 1, 2, 2, 2, 0, 2],
  [2, 2, 1, 2, 4, 2, 1, 2, 2, 1, 0, 2, 1, 1],
  [2, 2, 2, 1, 2, 4, 0, 2, 2, 1, 3, 3, 2, 1],
  [2, 2, 1, 1, 1, 0, 4, 2, 2, 2, 2, 2, 1, 2],
  [1, 2, 3, 1, 2, 2, 2, 4, 3, 0, 3, 2, 2, 1],
  [0, 3, 3, 1, 2, 2, 2, 3, 4, 1, 2, 2, 2, 1],
  [1, 1, 1, 2, 1, 1, 2, 0, 1, 4, 1, 1, 2, 1],
  [3, 2, 2, 2, 0, 3, 2, 3, 2, 1, 4, 2, 2, 1],
  [3, 3, 0, 2, 2, 3, 2, 2, 2, 1, 2, 4, 3, 2],
  [2, 2, 3, 0, 1, 2, 1, 2, 2, 2, 2, 3, 4, 2],
  [1, 0, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 2, 4],
]

const GANA_ORDER: Gana[] = ["Deva", "Manushya", "Rakshasa"]
// Rows: boy, columns: girl.
const GANA_SCORE = [
  [6, 6, 1],
  [5, 6, 0],
  [1, 0, 6],
]

const NADI_NAMES = ["Aadi (Vata)", "Madhya (Pitta)", "Antya (Kapha)"]

function maitriScore(a: SevenPlanet, b: SevenPlanet): number {
  if (a === b) return 5
  const ab = NATURAL_RELATIONS[a][b]
  const ba = NATURAL_RELATIONS[b][a]
  const pair = [ab, ba].sort().join("-")
  switch (pair) {
    case "friend-friend":
      return 5
    case "friend-neutral":
      return 4
    case "neutral-neutral":
      return 3
    case "enemy-friend":
      return 1
    case "enemy-neutral":
      return 0.5
    default:
      return 0
  }
}

function taraOk(from: number, to: number): boolean {
  const count = ((to - from + 27) % 27) + 1
  const rem = count % 9
  return !(rem === 3 || rem === 5 || rem === 7)
}

export function ashtakoota(boy: MoonPlacement, girl: MoonPlacement): MatchResult {
  const bSign = Math.floor(norm360(boy.moonLon) / 30)
  const gSign = Math.floor(norm360(girl.moonLon) / 30)
  const bNak = NAKSHATRAS[Math.floor(norm360(boy.moonLon) / (360 / 27)) % 27]
  const gNak = NAKSHATRAS[Math.floor(norm360(girl.moonLon) / (360 / 27)) % 27]

  const bVarna = VARNA[SIGNS[bSign].index % 4]
  const gVarna = VARNA[SIGNS[gSign].index % 4]
  const varna = VARNA_RANK[bVarna] >= VARNA_RANK[gVarna] ? 1 : 0

  const bVashya = vashyaOf(boy.moonLon)
  const gVashya = vashyaOf(girl.moonLon)
  const vashya = VASHYA_SCORE[VASHYA_ORDER.indexOf(bVashya)][VASHYA_ORDER.indexOf(gVashya)]

  const tara = (taraOk(gNak.index, bNak.index) ? 1.5 : 0) + (taraOk(bNak.index, gNak.index) ? 1.5 : 0)

  const yoni = YONI_SCORE[YONI_ORDER.indexOf(bNak.yoni)][YONI_ORDER.indexOf(gNak.yoni)]

  const bLord = SIGNS[bSign].lord
  const gLord = SIGNS[gSign].lord
  const maitri = maitriScore(bLord, gLord)

  const gana = GANA_SCORE[GANA_ORDER.indexOf(bNak.gana)][GANA_ORDER.indexOf(gNak.gana)]

  const dist = ((gSign - bSign + 12) % 12) + 1
  const badBhakoot = [2, 12, 5, 9, 6, 8].includes(dist)
  const bhakoot = badBhakoot ? 0 : 7

  const sameNadi = bNak.nadi === gNak.nadi
  const nadi = sameNadi ? 0 : 8

  const kootas: KootaResult[] = [
    { name: "Varna", score: varna, max: 1, boy: bVarna, girl: gVarna, description: "Spiritual compatibility and ego" },
    { name: "Vashya", score: vashya, max: 2, boy: bVashya, girl: gVashya, description: "Mutual attraction and control" },
    { name: "Tara", score: tara, max: 3, boy: bNak.name, girl: gNak.name, description: "Health and well-being (birth stars)" },
    { name: "Yoni", score: yoni, max: 4, boy: bNak.yoni, girl: gNak.yoni, description: "Physical and intimate compatibility" },
    { name: "Graha Maitri", score: maitri, max: 5, boy: bLord, girl: gLord, description: "Mental compatibility (Moon-sign lords)" },
    { name: "Gana", score: gana, max: 6, boy: bNak.gana, girl: gNak.gana, description: "Temperament" },
    { name: "Bhakoot", score: bhakoot, max: 7, boy: SIGNS[bSign].name, girl: SIGNS[gSign].name, description: "Family welfare and prosperity" },
    { name: "Nadi", score: nadi, max: 8, boy: NADI_NAMES[bNak.nadi], girl: NADI_NAMES[gNak.nadi], description: "Health and progeny" },
  ]
  const total = kootas.reduce((s, k) => s + k.score, 0)
  const verdict =
    total >= 32 ? "Excellent match" : total >= 25 ? "Very good match" : total >= 18 ? "Acceptable match" : "Not recommended without remedies"

  const notes: string[] = []
  if (badBhakoot) {
    const pair = [dist, 14 - dist].sort((a, b) => a - b).join("/")
    const friendly = bLord === gLord || (NATURAL_RELATIONS[bLord][gLord] === "friend" && NATURAL_RELATIONS[gLord][bLord] === "friend")
    if (pair === "6/8") notes.push("Bhakoot 6/8: Narada Purana 56.34.503–504 allows no exception for this placement.")
    else if (friendly)
      notes.push(
        `Bhakoot ${pair} with ${bLord === gLord ? "the same" : "mutually friendly"} sign lords: Narada Purana 56.34.504 treats this as acceptable. The score is not changed (requires validation).`,
      )
  }
  if (bSign === gSign && bNak.index !== gNak.index) notes.push("Same Moon sign, different nakshatras: called excellent in Narada Purana 56.34.497.")
  if (bNak.index === gNak.index) notes.push("Same birth nakshatra: Narada Purana 56.34.497–498 and 502 disagree (inauspicious in the same sign, pleasing elsewhere).")

  return {
    total,
    max: 36,
    kootas,
    verdict,
    doshas: { nadi: sameNadi, bhakoot: badBhakoot, gana: gana === 0 },
    southIndian: southIndianKootas(bNak.index, gNak.index),
    notes,
  }
}
