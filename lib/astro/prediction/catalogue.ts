/**
 * Declarative rule catalogue for deterministic predictions. Rules are plain data: the
 * evaluator (evaluate.ts) and timing (timing.ts) interpret them; scoring (engine.ts) only
 * adds the weights. Nothing here computes anything.
 *
 * Source: Mantreswara, Phaladeepika, tr. V. Subrahmanya Sastri (1950), chapter.sloka.
 * Weights are editorial (1 = minor, 3 = principal), not from the text and not calibrated
 * against outcomes: a score is a sum of rule points, never a probability.
 */
import type { PlanetId } from "../constants"
import type { Dignity } from "../types"

export type Category = "marriage" | "career"

/** A planet named directly, by house lordship, or by its role. */
export type PlanetRef = { planet: PlanetId } | { lordOf: number }

/** A set of planets a condition can range over. */
export type PlanetSet = "benefic" | "malefic" | PlanetRef | { anyOf: PlanetRef[] }

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  /** Some planet of `who` is in the house (from the Lagna); `exceptLordsOf` removes lords of those houses. */
  | { occupies: { who: PlanetSet; house: number; exceptLordsOf?: number[] } }
  /** Some planet of `who` casts a full aspect on the house. */
  | { aspects: { who: PlanetSet; house: number } }
  /** The planet is in one of the houses (from the Lagna). */
  | { placedIn: { who: PlanetRef; houses: number[] } }
  /** The planet's dignity is one of these. */
  | { dignity: { who: PlanetRef; in: Dignity[] } }
  | { combust: PlanetRef }
  /** Some planet of `who` is in the given houses counted from `from` (1 = with it). */
  | { relative: { who: PlanetSet; from: PlanetRef; houses: number[] } }
  /** Planets of `by` on both sides (2nd and 12th) of the planet. */
  | { hemmed: { target: PlanetRef; by: "benefic" | "malefic" } }

/** Planets whose periods time an event. */
export type Significator =
  | { lordOf: number }
  | { occupantsOf: number }
  | { aspectersOf: number }
  | { planet: PlanetId }
  /** Lord of the sign (D1) or navamsa (D9) occupied by a planet. */
  | { dispositorOf: PlanetRef; varga: "D1" | "D9" }
  | { yogakaraka: true }
  /** Planets placed in these houses from the Lagna. */
  | { inHouses: number[] }

/** Signs a transiting planet must occupy. */
export type TransitSigns =
  /** Signs in trine (1st, 5th, 9th) to the sign (D1) or navamsa sign (D9) of a planet. */
  | { trineTo: PlanetRef; varga: "D1" | "D9" }
  /** Houses counted from the natal Moon sign. */
  | { fromMoon: number[] }

export type Effect = "supportive" | "obstructive" | "change"

interface RuleBase {
  id: string
  category: Category
  effect: Effect
  weight: 1 | 2 | 3
  /** Plain statement of the rule as implemented. */
  text: string
  source: string | null
  status: "checked" | "requires-validation"
}

export interface NatalRule extends RuleBase {
  kind: "natal"
  when: Condition
}

export interface DashaRule extends RuleBase {
  kind: "dasha"
  significators: Significator[]
  /** Scale points by the period lord's dignity (Phaladeepika 20.30). */
  strengthModifier: boolean
  /** Restrict to periods whose lord is weak (debilitated, in an enemy sign or combust) or not weak. */
  lordCondition?: "weak" | "strong"
}

export interface DashaRelationRule extends RuleBase {
  kind: "dasha-relation"
  /** Antardasha lord in these houses counted from the mahadasha lord. */
  housesFromMahaLord: number[]
}

export interface TransitRule extends RuleBase {
  kind: "transit"
  planet: PlanetRef
  signs: TransitSigns
}

export type Rule = NatalRule | DashaRule | DashaRelationRule | TransitRule

const PF = "Phaladeepika"

export const RULES: readonly Rule[] = [
  // ------------------------------------------------------------------ marriage: natal
  {
    id: "MAR-N-01",
    category: "marriage",
    kind: "natal",
    effect: "supportive",
    weight: 2,
    text: "The 7th house is occupied or aspected by a benefic, by the 9th lord or by its own lord",
    source: `${PF} 10.1`,
    status: "checked",
    when: {
      any: [
        { occupies: { who: "benefic", house: 7 } },
        { aspects: { who: "benefic", house: 7 } },
        { occupies: { who: { anyOf: [{ lordOf: 9 }, { lordOf: 7 }] }, house: 7 } },
        { aspects: { who: { anyOf: [{ lordOf: 9 }, { lordOf: 7 }] }, house: 7 } },
      ],
    },
  },
  {
    id: "MAR-N-02",
    category: "marriage",
    kind: "natal",
    effect: "supportive",
    weight: 2,
    text: "The 7th lord is in its own or exaltation sign, or placed in the 7th",
    source: `${PF} 10.6`,
    status: "checked",
    when: { any: [{ dignity: { who: { lordOf: 7 }, in: ["own", "moolatrikona", "exalted"] } }, { placedIn: { who: { lordOf: 7 }, houses: [7] } }] },
  },
  {
    id: "MAR-N-03",
    category: "marriage",
    kind: "natal",
    effect: "supportive",
    weight: 1,
    text: "A benefic that does not rule the 6th, 8th or 12th occupies the 7th",
    source: `${PF} 10.7`,
    status: "checked",
    when: { occupies: { who: "benefic", house: 7, exceptLordsOf: [6, 8, 12] } },
  },
  {
    id: "MAR-N-04",
    category: "marriage",
    kind: "natal",
    effect: "obstructive",
    weight: 3,
    text: "The 7th lord is debilitated, in an enemy sign or combust",
    source: `${PF} 10.4, 10.15`,
    status: "checked",
    when: { any: [{ dignity: { who: { lordOf: 7 }, in: ["debilitated", "enemy"] } }, { combust: { lordOf: 7 } }] },
  },
  {
    id: "MAR-N-05",
    category: "marriage",
    kind: "natal",
    effect: "obstructive",
    weight: 2,
    text: "The 7th house is occupied or aspected by a malefic, with no benefic occupying or aspecting it",
    source: `${PF} 10.4, 10.7`,
    status: "checked",
    when: {
      all: [
        { any: [{ occupies: { who: "malefic", house: 7 } }, { aspects: { who: "malefic", house: 7 } }] },
        { not: { any: [{ occupies: { who: "benefic", house: 7 } }, { aspects: { who: "benefic", house: 7 } }] } },
      ],
    },
  },
  {
    id: "MAR-N-06",
    category: "marriage",
    kind: "natal",
    effect: "obstructive",
    weight: 2,
    text: "Venus is hemmed between malefics, or malefics occupy the 4th, 8th or 12th from Venus",
    source: `${PF} 10.1`,
    status: "checked",
    when: {
      any: [{ hemmed: { target: { planet: "Venus" }, by: "malefic" } }, { relative: { who: "malefic", from: { planet: "Venus" }, houses: [4, 8, 12] } }],
    },
  },
  {
    id: "MAR-N-07",
    category: "marriage",
    kind: "natal",
    effect: "obstructive",
    weight: 2,
    text: "The 7th lord is in the 5th, or the 5th or 8th lord is in the 7th",
    source: `${PF} 10.2`,
    status: "checked",
    when: {
      any: [
        { placedIn: { who: { lordOf: 7 }, houses: [5] } },
        { all: [{ placedIn: { who: { lordOf: 5 }, houses: [7] } }, { not: { placedIn: { who: { lordOf: 7 }, houses: [7] } } }] },
        { all: [{ placedIn: { who: { lordOf: 8 }, houses: [7] } }, { not: { placedIn: { who: { lordOf: 7 }, houses: [7] } } }] },
      ],
    },
  },

  // ------------------------------------------------------------------ marriage: timing
  {
    id: "MAR-D-01",
    category: "marriage",
    kind: "dasha",
    effect: "supportive",
    weight: 3,
    text: "Period of the 7th lord, of a planet in the 7th, or of a planet aspecting the 7th",
    source: `${PF} 10.13`,
    status: "checked",
    significators: [{ lordOf: 7 }, { occupantsOf: 7 }, { aspectersOf: 7 }],
    strengthModifier: true,
  },
  {
    id: "MAR-D-02",
    category: "marriage",
    kind: "dasha",
    effect: "supportive",
    weight: 2,
    text: "Period of Venus, of the Moon, or of the lord of the sign or navamsa occupied by the 7th lord. The text takes the strongest of these; the engine counts all four",
    source: `${PF} 10.14`,
    status: "requires-validation",
    significators: [{ planet: "Venus" }, { planet: "Moon" }, { dispositorOf: { lordOf: 7 }, varga: "D1" }, { dispositorOf: { lordOf: 7 }, varga: "D9" }],
    strengthModifier: true,
  },
  {
    id: "MAR-D-03",
    category: "marriage",
    kind: "dasha",
    effect: "obstructive",
    weight: 2,
    text: "Period of a weak 7th lord (debilitated, in an enemy sign or combust): separation",
    source: `${PF} 20.18`,
    status: "checked",
    significators: [{ lordOf: 7 }],
    strengthModifier: false,
    lordCondition: "weak",
  },
  {
    id: "MAR-T-01",
    category: "marriage",
    kind: "transit",
    effect: "supportive",
    weight: 2,
    text: "Jupiter transits a sign in trine to the sign of the 7th lord",
    source: `${PF} 10.14`,
    status: "checked",
    planet: { planet: "Jupiter" },
    signs: { trineTo: { lordOf: 7 }, varga: "D1" },
  },
  {
    id: "MAR-T-02",
    category: "marriage",
    kind: "transit",
    effect: "supportive",
    weight: 2,
    text: "Jupiter transits a sign in trine to the navamsa sign of the 7th lord",
    source: `${PF} 10.14`,
    status: "checked",
    planet: { planet: "Jupiter" },
    signs: { trineTo: { lordOf: 7 }, varga: "D9" },
  },
  {
    id: "MAR-T-03",
    category: "marriage",
    kind: "transit",
    effect: "supportive",
    weight: 1,
    text: "Venus transits a sign in trine to the sign of the Lagna lord (the navamsa alternative is not applied)",
    source: `${PF} 10.12`,
    status: "checked",
    planet: { planet: "Venus" },
    signs: { trineTo: { lordOf: 1 }, varga: "D1" },
  },
  {
    id: "MAR-T-04",
    category: "marriage",
    kind: "transit",
    effect: "supportive",
    weight: 1,
    text: "The 7th lord transits a sign in trine to the sign of the Lagna lord (the navamsa alternative is not applied)",
    source: `${PF} 10.12`,
    status: "checked",
    planet: { lordOf: 7 },
    signs: { trineTo: { lordOf: 1 }, varga: "D1" },
  },

  // ------------------------------------------------------------------ career: natal
  {
    id: "CAR-N-01",
    category: "career",
    kind: "natal",
    effect: "supportive",
    weight: 2,
    text: "The 10th lord is in a kendra or trikona and not in a dusthana, in its own, exaltation or a friendly sign",
    source: `${PF} 20.14`,
    status: "checked",
    when: {
      all: [
        { placedIn: { who: { lordOf: 10 }, houses: [1, 4, 5, 7, 9, 10] } },
        { dignity: { who: { lordOf: 10 }, in: ["exalted", "moolatrikona", "own", "friend"] } },
      ],
    },
  },
  {
    id: "CAR-N-02",
    category: "career",
    kind: "natal",
    effect: "obstructive",
    weight: 3,
    text: "The 10th lord is in the 6th, 8th or 12th, debilitated, in an enemy sign or combust",
    source: `${PF} 20.14, 20.19`,
    status: "checked",
    when: {
      any: [
        { placedIn: { who: { lordOf: 10 }, houses: [6, 8, 12] } },
        { dignity: { who: { lordOf: 10 }, in: ["debilitated", "enemy"] } },
        { combust: { lordOf: 10 } },
      ],
    },
  },
  {
    id: "CAR-N-03",
    category: "career",
    kind: "natal",
    effect: "supportive",
    weight: 1,
    text: "A benefic occupies or aspects the 10th house",
    source: null,
    status: "requires-validation",
    when: { any: [{ occupies: { who: "benefic", house: 10 } }, { aspects: { who: "benefic", house: 10 } }] },
  },

  // ------------------------------------------------------------------ career: timing
  {
    id: "CAR-D-01",
    category: "career",
    kind: "dasha",
    effect: "supportive",
    weight: 3,
    text: "Period of the 10th lord when not weak (not debilitated, in an enemy sign or combust): success, a permanent position",
    source: `${PF} 20.11`,
    status: "checked",
    significators: [{ lordOf: 10 }],
    strengthModifier: true,
    lordCondition: "strong",
  },
  {
    id: "CAR-D-02",
    category: "career",
    kind: "dasha",
    effect: "obstructive",
    weight: 2,
    text: "Period of a weak 10th lord (debilitated, in an enemy sign or combust): efforts fruitless, loss of honour",
    source: `${PF} 20.19`,
    status: "checked",
    significators: [{ lordOf: 10 }],
    strengthModifier: false,
    lordCondition: "weak",
  },
  {
    id: "CAR-D-03",
    category: "career",
    kind: "dasha",
    effect: "supportive",
    weight: 2,
    text: "Period of a yogakaraka (one planet ruling a kendra and a trikona)",
    source: `${PF} 20.45–20.48`,
    status: "checked",
    significators: [{ yogakaraka: true }],
    strengthModifier: true,
  },
  {
    id: "CAR-D-04",
    category: "career",
    kind: "dasha",
    effect: "supportive",
    weight: 1,
    text: "Period of a planet in the 10th house",
    source: null,
    status: "requires-validation",
    significators: [{ occupantsOf: 10 }],
    strengthModifier: true,
  },
  {
    id: "CAR-D-05",
    category: "career",
    kind: "dasha",
    effect: "change",
    weight: 2,
    text: "Period of a planet in the 6th, 8th or 12th: loss or change of position",
    source: `${PF} 20.14, 20.28`,
    status: "checked",
    significators: [{ inHouses: [6, 8, 12] }],
    strengthModifier: false,
  },
  {
    id: "CAR-R-01",
    category: "career",
    kind: "dasha-relation",
    effect: "obstructive",
    weight: 1,
    text: "Antardasha lord in the 6th, 8th or 12th from the mahadasha lord",
    source: `${PF} 20.29`,
    status: "checked",
    housesFromMahaLord: [6, 8, 12],
  },
  {
    id: "CAR-T-01",
    category: "career",
    kind: "transit",
    effect: "supportive",
    weight: 2,
    text: "Saturn transits the 3rd or 11th from the Moon: position, employment, honour",
    source: `${PF} 26.22–26.23`,
    status: "checked",
    planet: { planet: "Saturn" },
    signs: { fromMoon: [3, 11] },
  },
  {
    id: "CAR-T-02",
    category: "career",
    kind: "transit",
    effect: "obstructive",
    weight: 1,
    text: "Saturn transits the 10th from the Moon: loss of honour",
    source: `${PF} 26.20, 26.23`,
    status: "checked",
    planet: { planet: "Saturn" },
    signs: { fromMoon: [10] },
  },
  {
    id: "CAR-T-03",
    category: "career",
    kind: "transit",
    effect: "obstructive",
    weight: 1,
    text: "Jupiter transits the 10th from the Moon: risk to position",
    source: `${PF} 26.20`,
    status: "checked",
    planet: { planet: "Jupiter" },
    signs: { fromMoon: [10] },
  },
]

/** Profession indicated by the lord of the navamsa occupied by the 10th lord (Phaladeepika 5.2–5.8, paraphrased). */
export const PROFESSION_BY_PLANET: Partial<Record<PlanetId, string>> = {
  Sun: "Government or authority, medicine, metals, wool, trees and their produce",
  Moon: "Agriculture, cattle, water and marine products, cloth, travel",
  Mars: "Land, metals and minerals, fire and cooking, weapons, police or military",
  Mercury: "Writing and clerical work, accounts, poetry, astrology, learning and scripture",
  Jupiter: "Teaching, advising, religious or legal work, finance and lending, royal favour",
  Venus: "Arts and music, luxury goods, perfumes, silver, cattle and horses, work with women",
  Saturn: "Manual and service work, labour, wood and stone, roots and fruits",
}
