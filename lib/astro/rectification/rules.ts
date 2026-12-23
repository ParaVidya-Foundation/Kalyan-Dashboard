/**
 * Birth time rectification: the rules and every number that is a choice rather than a calculation.
 * Explained, with sources, in docs/birth-time-rectification.md. Change RULES_VERSION with any of them,
 * because saved reports name the version they were made with.
 *
 * Client-safe: no imports beyond types.
 */
import type { VargaDivision } from "../varga"

export const RULES_VERSION = "1.0.0"

export type MethodId = "parashari" | "kp" | "jaimini"
/** The first chosen method leads. Results of different methods are shown side by side and never added up. */
export const METHOD_IDS = ["parashari", "kp", "jaimini"] as const satisfies readonly MethodId[]

/** Chara karakas of the seven-planet scheme, highest degree first. */
export const KARAKAS = ["AK", "AmK", "BK", "MK", "PK", "GK", "DK"] as const
export type Karaka = (typeof KARAKAS)[number]

/** read: found in a source read for this feature. practice: commonly taught, no primary text was checked. */
export type RuleStatus = "read" | "practice"

export interface EventRule {
  group: EventGroup
  label: string
  /** Whole-sign houses from the Lagna; the first is the main one. `varga` is judged from its own Lagna. */
  parashari: { houses: readonly number[]; varga: { division: VargaDivision; house: number } | null; status: RuleStatus }
  /** Houses to be signified, and the cusp whose sub-lord is asked. */
  kp: { houses: readonly number[]; cusp: number; status: RuleStatus } | null
  /** Karaka, and the house counted from the running Chara Dasha sign. */
  jaimini: { karaka: Karaka; house: number; status: RuleStatus } | null
}

export const EVENT_GROUPS = {
  education: "Education",
  career: "Career",
  relationships: "Marriage and relationships",
  children: "Children",
  moves: "Relocation and travel",
  money: "Property and money",
  health: "Health",
  family: "Family",
} as const
export type EventGroup = keyof typeof EVENT_GROUPS

const CAREER_J = { karaka: "AmK", house: 10, status: "practice" } as const
const SPOUSE_J = { karaka: "DK", house: 7, status: "practice" } as const
const HEALTH_J = { karaka: "GK", house: 6, status: "practice" } as const

export const EVENT_RULES = {
  education: { group: "education", label: "Education or qualification", parashari: { houses: [5, 4], varga: { division: 24, house: 5 }, status: "read" }, kp: { houses: [4, 9, 11], cusp: 4, status: "practice" }, jaimini: { karaka: "PK", house: 5, status: "practice" } },
  job: { group: "career", label: "First job or new job", parashari: { houses: [10, 6], varga: { division: 10, house: 10 }, status: "read" }, kp: { houses: [2, 6, 10, 11], cusp: 10, status: "read" }, jaimini: CAREER_J },
  "career-change": { group: "career", label: "Career change", parashari: { houses: [10], varga: { division: 10, house: 10 }, status: "read" }, kp: { houses: [5, 9, 10], cusp: 10, status: "practice" }, jaimini: CAREER_J },
  promotion: { group: "career", label: "Promotion or recognition", parashari: { houses: [10, 11], varga: { division: 10, house: 10 }, status: "read" }, kp: { houses: [2, 6, 10, 11], cusp: 10, status: "read" }, jaimini: CAREER_J },
  marriage: { group: "relationships", label: "Marriage", parashari: { houses: [7, 2], varga: { division: 9, house: 7 }, status: "read" }, kp: { houses: [2, 7, 11], cusp: 7, status: "read" }, jaimini: SPOUSE_J },
  relationship: { group: "relationships", label: "Start of a relationship", parashari: { houses: [7, 5], varga: { division: 9, house: 7 }, status: "practice" }, kp: { houses: [5, 7, 11], cusp: 7, status: "practice" }, jaimini: SPOUSE_J },
  separation: { group: "relationships", label: "Separation or divorce", parashari: { houses: [7, 6], varga: { division: 9, house: 7 }, status: "practice" }, kp: { houses: [1, 6, 10], cusp: 7, status: "read" }, jaimini: null },
  child: { group: "children", label: "Birth of a child", parashari: { houses: [5, 9], varga: { division: 7, house: 5 }, status: "read" }, kp: { houses: [2, 5, 11], cusp: 5, status: "read" }, jaimini: { karaka: "PK", house: 5, status: "practice" } },
  relocation: { group: "moves", label: "Moving home", parashari: { houses: [4, 3], varga: { division: 4, house: 4 }, status: "practice" }, kp: { houses: [3, 10, 12], cusp: 4, status: "practice" }, jaimini: null },
  foreign: { group: "moves", label: "Foreign travel or settlement", parashari: { houses: [12, 9], varga: null, status: "practice" }, kp: { houses: [3, 9, 12], cusp: 12, status: "read" }, jaimini: null },
  property: { group: "money", label: "Property or vehicle purchase", parashari: { houses: [4, 11], varga: { division: 4, house: 4 }, status: "read" }, kp: { houses: [4, 11, 12], cusp: 4, status: "practice" }, jaimini: null },
  gain: { group: "money", label: "Major financial gain", parashari: { houses: [11, 2], varga: null, status: "read" }, kp: { houses: [2, 6, 11], cusp: 11, status: "practice" }, jaimini: null },
  loss: { group: "money", label: "Major financial loss", parashari: { houses: [12, 8], varga: null, status: "practice" }, kp: { houses: [5, 8, 12], cusp: 12, status: "practice" }, jaimini: null },
  illness: { group: "health", label: "Serious illness", parashari: { houses: [6, 8], varga: { division: 30, house: 6 }, status: "read" }, kp: { houses: [1, 6, 8, 12], cusp: 6, status: "practice" }, jaimini: HEALTH_J },
  accident: { group: "health", label: "Accident or injury", parashari: { houses: [8, 6], varga: { division: 30, house: 8 }, status: "practice" }, kp: { houses: [1, 8, 12], cusp: 8, status: "practice" }, jaimini: HEALTH_J },
  surgery: { group: "health", label: "Surgery", parashari: { houses: [8, 6], varga: { division: 30, house: 8 }, status: "practice" }, kp: { houses: [1, 8, 12], cusp: 8, status: "practice" }, jaimini: HEALTH_J },
  "father-loss": { group: "family", label: "Death of father", parashari: { houses: [9, 10, 3], varga: { division: 12, house: 9 }, status: "practice" }, kp: { houses: [3, 10], cusp: 9, status: "practice" }, jaimini: null },
  "mother-loss": { group: "family", label: "Death of mother", parashari: { houses: [4, 5, 10], varga: { division: 12, house: 4 }, status: "practice" }, kp: { houses: [5, 10], cusp: 4, status: "practice" }, jaimini: { karaka: "MK", house: 4, status: "practice" } },
  sibling: { group: "family", label: "Birth of a sibling", parashari: { houses: [3, 11], varga: { division: 3, house: 3 }, status: "read" }, kp: { houses: [3, 11], cusp: 3, status: "practice" }, jaimini: { karaka: "BK", house: 3, status: "practice" } },
  family: { group: "family", label: "Other family event", parashari: { houses: [2, 4], varga: null, status: "practice" }, kp: null, jaimini: null },
} as const satisfies Record<string, EventRule>

export type EventKind = keyof typeof EVENT_RULES
export const EVENT_KINDS = Object.keys(EVENT_RULES) as [EventKind, ...EventKind[]]
export const ruleOf = (kind: EventKind): EventRule => EVENT_RULES[kind]

/** How well a date is known: the days either side that are tested, in how many steps, and how much it counts. */
export const PRECISIONS = {
  day: { label: "Exact day", days: 0, samples: 1, weight: 1 },
  weeks: { label: "Within two weeks", days: 14, samples: 5, weight: 0.8 },
  months: { label: "Within three months", days: 91, samples: 7, weight: 0.6 },
  year: { label: "Only the year", days: 182, samples: 9, weight: 0.4 },
} as const
export type Precision = keyof typeof PRECISIONS

/** Every other choice, in one place. None of them comes from a classical text or a statistical study. */
export const SETTINGS = {
  /** Changes of the chart are located to this many seconds. */
  resolutionSeconds: 1,
  /** Ordinary dates of the same years of life, giving each chart its usual rate of fulfilled signs. */
  ordinaryDates: 60,
  ordinaryMarginYears: 3,
  ordinaryMinYears: 12,
  /** Sets of random dates that the real dates are compared with. */
  randomSets: 200,
  /** Winning stretches closer than this are one window. */
  joinSeconds: 60,
  /** An event speaks for or against a time when it is this far from the usual rate. */
  clearDifference: 0.1,
  minimum: { events: 3, groups: 2 },
  weak: { randomShare: 0.2, stability: 0.5 },
  moderate: { randomShare: 0.05, stability: 0.7, events: 5, groups: 3, exact: 3 },
  good: { randomShare: 0.02, stability: 0.85, events: 8, groups: 4, exact: 5, widthMinutes: 10 },
} as const

export const MAX_EVENTS = 40
export const MAX_AROUND_MINUTES = 720
