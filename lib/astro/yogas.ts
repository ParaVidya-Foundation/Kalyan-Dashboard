/**
 * Classical yoga and dosha detection from a computed chart (whole-sign houses).
 *
 * Every yoga records the rule as implemented, its source and the facts that made it fire
 * (`evidence`). Sources: Mantreswara, Phaladeepika, tr. V. Subrahmanya Sastri (2nd ed. 1950),
 * chapter.sloka. Rules without a text checked are marked `requires-validation`.
 * Conventions shared by all rules (see docs/astro-conventions.md):
 * - Houses are whole signs; "with" (conjunction) means the same sign.
 * - Benefics and malefics follow Phaladeepika 2.27: malefics are the Sun, Mars, Saturn,
 *   Rahu, Ketu and the waning Moon; Mercury is malefic when in the same sign as any of them;
 *   Jupiter, Venus, the waxing Moon and an unafflicted Mercury are benefics. The Moon is
 *   waxing when it is less than 180° ahead of the Sun (Shukla paksha).
 * - "Aspect" is the full graha drishti of Phaladeepika 2.23 by whole sign: every planet the
 *   7th; Mars also the 4th and 8th, Jupiter the 5th and 9th, Saturn the 3rd and 10th.
 *   Rahu and Ketu are given no aspect.
 */
import { EXALTATION, NATURAL_RELATIONS, SIGNS, type PlanetId, type SevenPlanet } from "./constants"
import { houseFrom, norm360 } from "./math"
import type { PlanetPosition, Yoga } from "./types"

const KENDRA = [1, 4, 7, 10]
const TRIKONA = [1, 5, 9]
const DUSTHANA = [6, 8, 12]
const SEVEN: SevenPlanet[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
/** Planets counted for the Moon- and Sun-based yogas (Phaladeepika 6.5, 6.8): neither luminary, nor the nodes. */
const STAR_PLANETS: PlanetId[] = ["Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
const FULL_ASPECT_EXTRA: Partial<Record<PlanetId, number[]>> = { Mars: [4, 8], Jupiter: [5, 9], Saturn: [3, 10] }
const PF = "Phaladeepika"

interface Ctx {
  asc: number
  p: Record<PlanetId, PlanetPosition>
}

const signOf = (c: Ctx, id: PlanetId) => c.p[id].sign
const houseOf = (c: Ctx, id: PlanetId) => houseFrom(c.asc, c.p[id].sign)
const lordOfHouse = (c: Ctx, house: number) => SIGNS[(c.asc + house - 1) % 12].lord
const signName = (s: number) => SIGNS[s].name
const ownOrExaltedSign = (id: PlanetId, sign: number) => SIGNS[sign].lord === id || EXALTATION[id].sign === sign
const debilitationSign = (id: PlanetId) => (EXALTATION[id].sign + 6) % 12
const where = (c: Ctx, id: PlanetId) => `${id} in ${signName(signOf(c, id))} (house ${houseOf(c, id)})`

/** Waxing Moon: less than 180° ahead of the Sun. */
export function moonWaxing(sunLon: number, moonLon: number): boolean {
  return norm360(moonLon - sunLon) < 180
}

/** Phaladeepika 2.27 classification for the planets in this chart. */
export function beneficMap(planets: readonly PlanetPosition[]): Record<PlanetId, boolean> {
  const p = Object.fromEntries(planets.map((x) => [x.id, x])) as Record<PlanetId, PlanetPosition>
  const waxing = moonWaxing(p.Sun.longitude, p.Moon.longitude)
  const malefics: PlanetId[] = ["Sun", "Mars", "Saturn", "Rahu", "Ketu", ...(waxing ? [] : (["Moon"] as PlanetId[]))]
  const mercuryAfflicted = malefics.some((m) => p[m].sign === p.Mercury.sign)
  return {
    Sun: false,
    Moon: waxing,
    Mars: false,
    Mercury: !mercuryAfflicted,
    Jupiter: true,
    Venus: true,
    Saturn: false,
    Rahu: false,
    Ketu: false,
  }
}

/** Whether `from` casts a full aspect (Phaladeepika 2.23, whole sign) on `toSign`. */
export function fullAspect(from: PlanetId, fromSign: number, toSign: number): boolean {
  if (from === "Rahu" || from === "Ketu") return false
  const h = houseFrom(fromSign, toSign)
  return h === 7 || (FULL_ASPECT_EXTRA[from] ?? []).includes(h)
}

export interface YogaSpec {
  id: string
  name: string
  category: Yoga["category"]
  present: boolean
  description: string
  planets?: PlanetId[]
  rule: string
  source: string | null
  status?: Yoga["status"]
  evidence?: string[]
  cancellation?: string | null
}

export function yoga(s: YogaSpec): Yoga {
  return {
    name: s.name,
    category: s.category,
    present: s.present,
    description: s.description,
    planets: s.planets ?? [],
    id: s.id,
    rule: s.rule,
    source: s.source,
    status: s.status ?? (s.source ? "checked" : "requires-validation"),
    evidence: s.evidence ?? [],
    cancellation: s.cancellation ?? null,
  }
}

/** Kaal Sarp names by Rahu's house from the Lagna (modern usage). */
export const KAAL_SARP_TYPES = [
  "Anant",
  "Kulik",
  "Vasuki",
  "Shankhpal",
  "Padma",
  "Mahapadma",
  "Takshak",
  "Karkotak",
  "Shankhachud",
  "Ghatak",
  "Vishdhar",
  "Sheshnag",
] as const

export function detectYogas(asc: number, planets: PlanetPosition[]): Yoga[] {
  const p = Object.fromEntries(planets.map((x) => [x.id, x])) as Record<PlanetId, PlanetPosition>
  const c: Ctx = { asc, p }
  const benefic = beneficMap(planets)
  const out: Yoga[] = []
  const moon = signOf(c, "Moon")
  const sun = signOf(c, "Sun")
  const fromMoon = (id: PlanetId) => houseFrom(moon, signOf(c, id))
  const fromSun = (id: PlanetId) => houseFrom(sun, signOf(c, id))
  const kind = (id: PlanetId) => (benefic[id] ? "benefic" : "malefic")

  // ---- Gaja Kesari and Shakata (Phaladeepika 6.14)
  const jupFromMoon = fromMoon("Jupiter")
  const moonFromJup = houseFrom(signOf(c, "Jupiter"), moon)
  out.push(
    yoga({
      id: "gaja-kesari",
      name: "Gaja Kesari",
      category: "lunar",
      present: KENDRA.includes(jupFromMoon),
      description: "Jupiter in a kendra (1, 4, 7, 10) from the Moon: wisdom, reputation and lasting prosperity.",
      planets: ["Jupiter", "Moon"],
      rule: "Moon in a kendra from Jupiter (equivalently Jupiter in a kendra from the Moon)",
      source: `${PF} 6.14`,
      evidence: [
        `Jupiter is ${jupFromMoon} from the Moon`,
        `Jupiter: ${p.Jupiter.dignity}${p.Jupiter.combust ? ", combust" : ""}${p.Jupiter.retrograde ? ", retrograde" : ""}`,
      ],
    }),
  )
  const shakataBase = [6, 8, 12].includes(moonFromJup)
  const shakataCancelled = shakataBase && KENDRA.includes(houseOf(c, "Moon"))
  out.push(
    yoga({
      id: "shakata",
      name: "Shakata",
      category: "dosha",
      present: shakataBase && !shakataCancelled,
      description: "Moon in the 6th, 8th or 12th from Jupiter: fluctuating fortune, unless the Moon is in a kendra from the Lagna.",
      planets: ["Moon", "Jupiter"],
      rule: "Moon in the 6th, 8th or 12th from Jupiter; cancelled when the Moon is in a kendra from the Lagna",
      source: `${PF} 6.14`,
      evidence: [`Moon is ${moonFromJup} from Jupiter`, `Moon is in house ${houseOf(c, "Moon")} from the Lagna`],
      cancellation: shakataCancelled ? "Moon in a kendra from the Lagna" : null,
    }),
  )

  out.push(
    yoga({
      id: "budha-aditya",
      name: "Budha-Aditya",
      category: "solar",
      present: sun === signOf(c, "Mercury"),
      description: "Sun and Mercury in the same sign: intelligence, communication skill and recognition.",
      planets: ["Sun", "Mercury"],
      rule: "Sun and Mercury in the same sign. Mercury is never more than about 28° from the Sun, so this is common; combustion is reported, not applied",
      source: null,
      evidence: [
        `Mercury is ${Math.abs(((p.Mercury.longitude - p.Sun.longitude + 540) % 360) - 180).toFixed(1)}° from the Sun${p.Mercury.combust ? " (combust)" : ""}`,
      ],
    }),
  )

  out.push(
    yoga({
      id: "chandra-mangala",
      name: "Chandra-Mangala",
      category: "dhana",
      present: moon === signOf(c, "Mars"),
      description: "Moon and Mars together: earning ability through enterprise.",
      planets: ["Moon", "Mars"],
      rule: "Moon and Mars in the same sign",
      source: null,
    }),
  )

  // ---- Pancha Mahapurusha (Phaladeepika 6.1–6.4): own or exaltation sign in a kendra from the Lagna or the Moon
  const mpy: [PlanetId, string, string][] = [
    ["Mars", "Ruchaka", "courage, leadership, physical strength"],
    ["Mercury", "Bhadra", "intellect, eloquence, commerce"],
    ["Jupiter", "Hamsa", "virtue, learning, spiritual standing"],
    ["Venus", "Malavya", "beauty, luxury, artistic refinement"],
    ["Saturn", "Sasa", "authority, discipline, command over people"],
  ]
  for (const [planet, name, gives] of mpy) {
    const dignified = ownOrExaltedSign(planet, signOf(c, planet))
    const refs = [
      ["Lagna", houseOf(c, planet)],
      ["Moon", fromMoon(planet)],
    ] as const
    const hits = refs.filter(([, h]) => KENDRA.includes(h))
    out.push(
      yoga({
        id: `mahapurusha-${name.toLowerCase()}`,
        name: `${name} (Mahapurusha)`,
        category: "mahapurusha",
        present: dignified && hits.length > 0,
        description: `${planet} in its own or exaltation sign in a kendra from the Lagna or the Moon: ${gives}.`,
        planets: [planet],
        rule: `${planet} in its own or exaltation sign, in a kendra from the Lagna or from the Moon`,
        source: `${PF} 6.1–6.4`,
        evidence: [
          `${planet} in ${signName(signOf(c, planet))}: ${dignified ? (EXALTATION[planet].sign === signOf(c, planet) ? "exaltation sign" : "own sign") : "neither own nor exaltation sign"}`,
          ...refs.map(([r, h]) => `house ${h} from the ${r}`),
        ],
      }),
    )
  }

  // ---- Moon-based yogas (Phaladeepika 6.5–6.7)
  const in2 = STAR_PLANETS.filter((x) => fromMoon(x) === 2)
  const in12 = STAR_PLANETS.filter((x) => fromMoon(x) === 12)
  const lunarEvidence = [`2nd from the Moon: ${in2.join(", ") || "none"}`, `12th from the Moon: ${in12.join(", ") || "none"}`]
  out.push(
    yoga({
      id: "sunapha",
      name: "Sunapha",
      category: "lunar",
      present: in2.length > 0 && in12.length === 0,
      description: "Planets (other than the Sun) in the 2nd from the Moon: self-earned wealth and intelligence.",
      planets: in2,
      rule: "Mars, Mercury, Jupiter, Venus or Saturn in the 2nd from the Moon and none in the 12th",
      source: `${PF} 6.5–6.6`,
      evidence: lunarEvidence,
    }),
  )
  out.push(
    yoga({
      id: "anapha",
      name: "Anapha",
      category: "lunar",
      present: in12.length > 0 && in2.length === 0,
      description: "Planets in the 12th from the Moon: good health, character and renown.",
      planets: in12,
      rule: "Mars, Mercury, Jupiter, Venus or Saturn in the 12th from the Moon and none in the 2nd",
      source: `${PF} 6.5–6.6`,
      evidence: lunarEvidence,
    }),
  )
  out.push(
    yoga({
      id: "durudhara",
      name: "Durudhara",
      category: "lunar",
      present: in2.length > 0 && in12.length > 0,
      description: "Planets on both sides of the Moon: wealth, comforts and generosity.",
      planets: [...in2, ...in12],
      rule: "Mars, Mercury, Jupiter, Venus or Saturn in both the 2nd and the 12th from the Moon",
      source: `${PF} 6.5–6.6`,
      evidence: lunarEvidence,
    }),
  )
  const withMoon = STAR_PLANETS.filter((x) => signOf(c, x) === moon)
  const kendraPlanets = STAR_PLANETS.filter((x) => KENDRA.includes(fromMoon(x)) || KENDRA.includes(houseOf(c, x)))
  const kemadruma = in2.length === 0 && in12.length === 0
  const kemaCancel = withMoon.length
    ? `${withMoon.join(", ")} with the Moon`
    : kendraPlanets.length
      ? `${kendraPlanets.join(", ")} in a kendra from the Lagna or the Moon`
      : null
  out.push(
    yoga({
      id: "kemadruma",
      name: "Kemadruma",
      category: "dosha",
      present: kemadruma && !kemaCancel,
      description:
        kemadruma && kemaCancel
          ? "No planets beside the Moon, but cancelled (Kemadruma bhanga) by planets in kendras or with the Moon."
          : "No planets in the 2nd, 12th or with the Moon: periods of struggle and isolation unless cancelled.",
      planets: ["Moon"],
      rule: "None of Mars, Mercury, Jupiter, Venus, Saturn in the 2nd or 12th from the Moon; cancelled when one of them is with the Moon or in a kendra from the Lagna or the Moon",
      source: `${PF} 6.5`,
      evidence: lunarEvidence,
      cancellation: kemadruma ? kemaCancel : null,
    }),
  )

  // ---- Sun-based yogas (Phaladeepika 6.8, 6.10): benefic or malefic variant reported
  const s2 = STAR_PLANETS.filter((x) => fromSun(x) === 2)
  const s12 = STAR_PLANETS.filter((x) => fromSun(x) === 12)
  const variant = (ids: PlanetId[]) => (ids.every((x) => benefic[x]) ? "Shubha (benefic)" : ids.every((x) => !benefic[x]) ? "Papa (malefic)" : "mixed")
  const solarEvidence = [
    `2nd from the Sun: ${s2.map((x) => `${x} (${kind(x)})`).join(", ") || "none"}`,
    `12th from the Sun: ${s12.map((x) => `${x} (${kind(x)})`).join(", ") || "none"}`,
  ]
  out.push(
    yoga({
      id: "vesi",
      name: "Vesi",
      category: "solar",
      present: s2.length > 0 && s12.length === 0,
      description: "Planets in the 2nd from the Sun: balanced outlook and fortune (reversed when the planets are malefic).",
      planets: s2,
      rule: "Mars, Mercury, Jupiter, Venus or Saturn in the 2nd from the Sun and none in the 12th; benefic or malefic variant by the planets' nature",
      source: `${PF} 6.8, 6.10`,
      evidence: s2.length ? [...solarEvidence, `variant: ${variant(s2)}`] : solarEvidence,
    }),
  )
  out.push(
    yoga({
      id: "vasi",
      name: "Vasi",
      category: "solar",
      present: s12.length > 0 && s2.length === 0,
      description: "Planets in the 12th from the Sun: prosperity and generosity (reversed when the planets are malefic).",
      planets: s12,
      rule: "Mars, Mercury, Jupiter, Venus or Saturn in the 12th from the Sun and none in the 2nd; benefic or malefic variant by the planets' nature",
      source: `${PF} 6.8, 6.10`,
      evidence: s12.length ? [...solarEvidence, `variant: ${variant(s12)}`] : solarEvidence,
    }),
  )
  out.push(
    yoga({
      id: "ubhayachari",
      name: "Ubhayachari",
      category: "solar",
      present: s2.length > 0 && s12.length > 0,
      description: "Planets on both sides of the Sun: eloquence and high status (reversed when the planets are malefic).",
      planets: [...s2, ...s12],
      rule: "Mars, Mercury, Jupiter, Venus or Saturn in both the 2nd and the 12th from the Sun",
      source: `${PF} 6.8, 6.10`,
      evidence: s2.length && s12.length ? [...solarEvidence, `variant: ${variant([...s2, ...s12])}`] : solarEvidence,
    }),
  )

  // ---- Adhi (Phaladeepika 6.42): benefics in the 6th, 7th, 8th from the Moon or the Lagna
  const adhiFrom = (ref: "Moon" | "Lagna") =>
    (["Mercury", "Jupiter", "Venus", ...(ref === "Lagna" ? (["Moon"] as PlanetId[]) : [])] as PlanetId[]).filter(
      (x) => benefic[x] && [6, 7, 8].includes(ref === "Moon" ? fromMoon(x) : houseOf(c, x)),
    )
  const adhiMoon = adhiFrom("Moon")
  const adhiLagna = adhiFrom("Lagna")
  out.push(
    yoga({
      id: "adhi",
      name: "Adhi",
      category: "raja",
      present: adhiMoon.length >= 2 || adhiLagna.length >= 2,
      description: "Benefics in the 6th, 7th and 8th from the Moon or the Lagna: leadership, comfort and long life.",
      planets: adhiMoon.length >= adhiLagna.length ? adhiMoon : adhiLagna,
      rule: "At least two benefics in the 6th, 7th or 8th from the Moon (Chandradhi) or from the Lagna (Lagnadhi). The text says 'benefics' without a number; two is the engine's reading",
      source: `${PF} 6.42`,
      status: "requires-validation",
      evidence: [`from the Moon: ${adhiMoon.join(", ") || "none"}`, `from the Lagna: ${adhiLagna.join(", ") || "none"}`],
    }),
  )

  // ---- Amala (Phaladeepika 6.19)
  const amala = (["Moon", "Mercury", "Jupiter", "Venus"] as PlanetId[]).filter(
    (x) => benefic[x] && (houseOf(c, x) === 10 || (x !== "Moon" && fromMoon(x) === 10)),
  )
  out.push(
    yoga({
      id: "amala",
      name: "Amala",
      category: "other",
      present: amala.length > 0,
      description: "A benefic in the 10th from the Lagna or Moon: spotless reputation.",
      planets: amala,
      rule: "A benefic in the 10th from the Lagna or from the Moon",
      source: `${PF} 6.19`,
      evidence: amala.map((x) => where(c, x)),
    }),
  )

  // ---- Lakshmi (Phaladeepika 6.21)
  const ninthLord = lordOfHouse(c, 9)
  const lakshmiPlanets = Array.from(new Set<PlanetId>([ninthLord, "Venus"]))
  const lakshmiOk = (x: PlanetId) => ownOrExaltedSign(x, signOf(c, x)) && (KENDRA.includes(houseOf(c, x)) || TRIKONA.includes(houseOf(c, x)))
  out.push(
    yoga({
      id: "lakshmi",
      name: "Lakshmi",
      category: "dhana",
      present: lakshmiPlanets.every(lakshmiOk),
      description: "The 9th lord and Venus in their own or exaltation signs in kendras or trikonas: wealth and good fortune.",
      planets: lakshmiPlanets,
      rule: "The 9th lord and Venus each in its own or exaltation sign and in a kendra or trikona from the Lagna",
      source: `${PF} 6.21`,
      evidence: lakshmiPlanets.map((x) => `${where(c, x)}: ${ownOrExaltedSign(x, signOf(c, x)) ? "own/exaltation sign" : "not own/exaltation sign"}`),
    }),
  )

  // ---- Saraswati (Phaladeepika 6.26)
  const sarHouses = [1, 2, 4, 5, 7, 9, 10]
  const sarTrio: PlanetId[] = ["Jupiter", "Venus", "Mercury"]
  const jupSignLord = SIGNS[signOf(c, "Jupiter")].lord
  const jupDignified = ownOrExaltedSign("Jupiter", signOf(c, "Jupiter")) || NATURAL_RELATIONS.Jupiter[jupSignLord] === "friend"
  out.push(
    yoga({
      id: "saraswati",
      name: "Saraswati",
      category: "other",
      present: sarTrio.every((x) => sarHouses.includes(houseOf(c, x))) && jupDignified,
      description: "Jupiter, Venus and Mercury in kendras, trikonas or the 2nd, Jupiter well placed: learning and eloquence.",
      planets: sarTrio,
      rule: "Jupiter, Venus and Mercury each in a kendra, trikona or the 2nd from the Lagna, with Jupiter in its own, exaltation or a (naturally) friendly sign. The text's further 'strong' is not applied",
      source: `${PF} 6.26`,
      evidence: [...sarTrio.map((x) => where(c, x)), `Jupiter's sign lord ${jupSignLord}: ${jupDignified ? "own, exaltation or friend" : "not friendly"}`],
    }),
  )

  // ---- Kartari (Phaladeepika 6.8, 6.11): both sides of the Lagna
  const nine: PlanetId[] = [...SEVEN, "Rahu", "Ketu"]
  const in2L = nine.filter((x) => houseOf(c, x) === 2)
  const in12L = nine.filter((x) => houseOf(c, x) === 12)
  const kartariEvidence = [
    `2nd: ${in2L.map((x) => `${x} (${kind(x)})`).join(", ") || "none"}`,
    `12th: ${in12L.map((x) => `${x} (${kind(x)})`).join(", ") || "none"}`,
  ]
  const shubhaK = in2L.some((x) => benefic[x]) && in12L.some((x) => benefic[x])
  const papaK = in2L.some((x) => !benefic[x]) && in12L.some((x) => !benefic[x])
  out.push(
    yoga({
      id: "shubha-kartari",
      name: "Shubha Kartari",
      category: "other",
      present: shubhaK,
      description: "Benefics on both sides of the Lagna (2nd and 12th): protection, long life and wealth.",
      planets: [...in2L, ...in12L].filter((x) => benefic[x]),
      rule: "A benefic in the 2nd and a benefic in the 12th from the Lagna",
      source: `${PF} 6.8, 6.11`,
      evidence: kartariEvidence,
    }),
  )
  out.push(
    yoga({
      id: "papa-kartari",
      name: "Papa Kartari",
      category: "dosha",
      present: papaK,
      description: "Malefics on both sides of the Lagna (2nd and 12th): hemmed in by difficulties.",
      planets: [...in2L, ...in12L].filter((x) => !benefic[x]),
      rule: "A malefic in the 2nd and a malefic in the 12th from the Lagna",
      source: `${PF} 6.8, 6.11`,
      evidence: kartariEvidence,
    }),
  )

  // ---- Raja yoga: kendra lord with trikona lord
  const rajaPairs: string[] = []
  const rajaPlanets = new Set<PlanetId>()
  for (const k of KENDRA) {
    for (const t of TRIKONA) {
      const kl = lordOfHouse(c, k)
      const tl = lordOfHouse(c, t)
      if (kl === tl) {
        if (k !== 1 && t !== 1) {
          rajaPairs.push(`${kl} rules both house ${k} and house ${t} (Yogakaraka)`)
          rajaPlanets.add(kl)
        }
        continue
      }
      const together = signOf(c, kl) === signOf(c, tl)
      const exchange = SIGNS[signOf(c, kl)].lord === tl && SIGNS[signOf(c, tl)].lord === kl
      if (together || exchange) {
        rajaPairs.push(`${kl} (lord of ${k}) ${together ? "with" : "exchanging signs with"} ${tl} (lord of ${t})`)
        rajaPlanets.add(kl)
        rajaPlanets.add(tl)
      }
    }
  }
  const rajaUnique = Array.from(new Set(rajaPairs))
  out.push(
    yoga({
      id: "raja",
      name: "Raja Yoga",
      category: "raja",
      present: rajaUnique.length > 0,
      description: rajaUnique.length > 0 ? rajaUnique.join("; ") + "." : "Association of kendra and trikona lords: power and success.",
      planets: Array.from(rajaPlanets),
      rule: "A kendra lord and a trikona lord in the same sign or exchanging signs, or one planet ruling a kendra and a trikona other than the Lagna. Mutual aspect is not counted; no strength test",
      source: null,
      evidence: rajaUnique,
    }),
  )

  // ---- Dharma-Karmadhipati (Phaladeepika 6.37): 9th and 10th lords together in a good house
  const l9 = lordOfHouse(c, 9)
  const l10 = lordOfHouse(c, 10)
  const dkTogether = l9 === l10 || signOf(c, l9) === signOf(c, l10)
  const dkHouse = houseOf(c, l9)
  out.push(
    yoga({
      id: "dharma-karmadhipati",
      name: "Dharma-Karmadhipati",
      category: "raja",
      present: dkTogether && !DUSTHANA.includes(dkHouse),
      description: "Lords of the 9th and 10th together in a good house: fortune through one's work.",
      planets: Array.from(new Set([l9, l10])),
      rule: "The 9th and 10th lords in the same sign (or one planet ruling both), not in the 6th, 8th or 12th",
      source: `${PF} 6.37`,
      evidence: l9 === l10 ? [`${l9} rules both the 9th and the 10th, in house ${dkHouse}`] : [where(c, l9), where(c, l10)],
    }),
  )

  // ---- Viparita: lords of 6, 8, 12 in 6, 8, 12 (Phaladeepika 6.57, 6.63, 6.65, 6.69)
  const viparitaNames: Record<number, [string, string]> = {
    6: ["Harsha", "happiness, a strong constitution and victory over enemies"],
    8: ["Sarala", "long life, fearlessness and prosperity"],
    12: ["Vimala", "thrift, independence and good conduct"],
  }
  const viparita = DUSTHANA.filter((h) => DUSTHANA.includes(houseOf(c, lordOfHouse(c, h))))
  out.push(
    yoga({
      id: "viparita-raja",
      name: "Viparita Raja",
      category: "raja",
      present: viparita.length > 0,
      description: "Lords of dusthanas (6, 8, 12) placed in dusthanas: success arising from adversity.",
      planets: viparita.map((h) => lordOfHouse(c, h)),
      rule: "Any of the lords of the 6th, 8th and 12th in the 6th, 8th or 12th (Harsha, Sarala, Vimala)",
      source: `${PF} 6.57`,
      evidence: DUSTHANA.map((h) => `lord of ${h}: ${where(c, lordOfHouse(c, h))}`),
    }),
  )
  for (const h of DUSTHANA) {
    const lord = lordOfHouse(c, h)
    const [name, gives] = viparitaNames[h]
    out.push(
      yoga({
        id: `viparita-${name.toLowerCase()}`,
        name,
        category: "raja",
        present: DUSTHANA.includes(houseOf(c, lord)),
        description: `Lord of the ${h}th in the 6th, 8th or 12th: ${gives}.`,
        planets: [lord],
        rule: `Lord of the ${h}th in the 6th, 8th or 12th. The text's alternative (the ${h}th house with or aspected by malefics) is not applied`,
        source: `${PF} 6.57, 6.${h === 6 ? 63 : h === 8 ? 65 : 69}`,
        evidence: [`lord of ${h}: ${where(c, lord)}`],
      }),
    )
  }

  // ---- Parivartana (sign exchange)
  const exchanges: string[] = []
  const exchangePlanets: PlanetId[] = []
  for (let i = 0; i < SEVEN.length; i++) {
    for (let j = i + 1; j < SEVEN.length; j++) {
      const a = SEVEN[i]
      const b = SEVEN[j]
      if (SIGNS[signOf(c, a)].lord === b && SIGNS[signOf(c, b)].lord === a) {
        exchanges.push(`${a} ↔ ${b}`)
        exchangePlanets.push(a, b)
      }
    }
  }
  out.push(
    yoga({
      id: "parivartana",
      name: "Parivartana",
      category: "other",
      present: exchanges.length > 0,
      description: exchanges.length ? `Mutual sign exchange: ${exchanges.join(", ")}.` : "Mutual exchange of signs between two planets.",
      planets: exchangePlanets,
      rule: "Two of the seven planets each in a sign owned by the other",
      source: null,
      evidence: exchanges,
    }),
  )

  // ---- Neecha Bhanga Raja (Phaladeepika 7.26–7.30)
  const nb: PlanetId[] = []
  const nbEvidence: string[] = []
  for (const x of SEVEN) {
    if (signOf(c, x) !== debilitationSign(x)) continue
    const dispositor = SIGNS[signOf(c, x)].lord
    const exaltLord = SIGNS[EXALTATION[x].sign].lord
    const reasons: string[] = []
    for (const [label, l] of [
      ["lord of the debilitation sign", dispositor],
      ["lord of the exaltation sign", exaltLord],
    ] as const) {
      const fromL = houseOf(c, l)
      const fromM = fromMoon(l)
      if (KENDRA.includes(fromL) || KENDRA.includes(fromM)) reasons.push(`${label} ${l} in a kendra (house ${fromL} from the Lagna, ${fromM} from the Moon)`)
    }
    if (dispositor !== x && fullAspect(dispositor, signOf(c, dispositor), signOf(c, x))) reasons.push(`aspected by its sign lord ${dispositor}`)
    nbEvidence.push(`${x} debilitated in ${signName(signOf(c, x))}: ${reasons.length ? reasons.join("; ") : "no cancellation"}`)
    if (reasons.length) nb.push(x)
  }
  out.push(
    yoga({
      id: "neecha-bhanga-raja",
      name: "Neecha Bhanga Raja",
      category: "raja",
      present: nb.length > 0,
      description: "Debilitation cancelled by the dispositor or exaltation lord in a kendra, or the dispositor's aspect: rise after early setbacks.",
      planets: nb,
      rule: "A planet in its debilitation sign whose sign lord or exaltation-sign lord is in a kendra from the Lagna or the Moon, or which is aspected by its sign lord",
      source: `${PF} 7.26–7.30`,
      evidence: nbEvidence,
    }),
  )

  // ---- Kaal Sarp (modern; no classical source)
  const rahu = p.Rahu.longitude
  const sides = SEVEN.map((x) => (p[x].longitude - rahu + 360) % 360 < 180)
  const kaalSarp = sides.every(Boolean) || sides.every((s) => !s)
  const rahuHouse = houseOf(c, "Rahu")
  out.push(
    yoga({
      id: "kaal-sarp",
      name: "Kaal Sarp",
      category: "dosha",
      present: kaalSarp,
      description: kaalSarp
        ? `All seven planets hemmed between Rahu and Ketu (${KAAL_SARP_TYPES[rahuHouse - 1]} type, Rahu in house ${rahuHouse}): delays and karmic intensity.`
        : "All seven planets hemmed between Rahu and Ketu: delays and karmic intensity.",
      planets: ["Rahu", "Ketu"],
      rule: "All seven planets within one half of the zodiac bounded by Rahu and Ketu (by longitude). Type named by Rahu's house from the Lagna (modern usage)",
      source: null,
      evidence: kaalSarp ? [`all planets ${sides[0] ? "from Rahu to Ketu" : "from Ketu to Rahu"}`, `Rahu in house ${rahuHouse}`] : [],
    }),
  )

  return out
}

/** Mangal (Kuja) dosha: Mars in 1, 2, 4, 7, 8 or 12 from Lagna, Moon or Venus. */
export function manglik(asc: number, planets: PlanetPosition[]) {
  const p = Object.fromEntries(planets.map((x) => [x.id, x])) as Record<PlanetId, PlanetPosition>
  const bad = [1, 2, 4, 7, 8, 12]
  const mars = p.Mars.sign
  return {
    fromLagna: bad.includes(houseFrom(asc, mars)),
    fromMoon: bad.includes(houseFrom(p.Moon.sign, mars)),
    fromVenus: bad.includes(houseFrom(p.Venus.sign, mars)),
    marsHouse: houseFrom(asc, mars),
  }
}
