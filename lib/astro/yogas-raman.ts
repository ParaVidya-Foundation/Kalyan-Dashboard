/**
 * Yogas from B. V. Raman, Three Hundred Important Combinations, Part I (1st ed. 1947), which holds
 * combinations 1–162. `source` gives the book's own number.
 *
 * Only yogas whose rule can be read in the book and tested on a chart are here. Left out on purpose:
 * - rules that need Vaiseshikamsa, Gulika or Kala bala, or whose page is missing from the copy used;
 * - rules that hold in about half of all charts and so say nothing (121, 136 first form, 112 with one planet);
 * - readings about illness, build, lying or poverty (114–120, 148–157, 161): the library explains them.
 * Yogas already in `yogas.ts` (Gaja Kesari, Sunapha, Hamsa and so on) are not repeated.
 *
 * Conventions are those of `yogas.ts`: whole-sign houses, "with" means the same sign, full aspects.
 * "Strong", which the book leaves open, means here: in its own, exaltation or a natural friend's sign, and not
 * combust. A yoga that depends on such a choice has the status `requires-validation`.
 */
import { EXALTATION, NATURAL_RELATIONS, SIGNS, type PlanetId, type SevenPlanet } from "./constants"
import { houseFrom, norm360 } from "./math"
import type { BirthChart, BirthInput, PlanetPosition, Yoga } from "./types"
import { vargaSign } from "./varga"
import { fullAspect, yoga, type YogaSpec } from "./yogas"

const KENDRA = [1, 4, 7, 10]
const KENDRA_TRIKONA = [1, 4, 5, 7, 9, 10]
const SEVEN: SevenPlanet[] = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"]
const BENEFICS: SevenPlanet[] = ["Mercury", "Jupiter", "Venus"]
const MALEFICS: PlanetId[] = ["Sun", "Mars", "Saturn"]

export interface BookYogaOptions {
  /** Longitude of the Lagna: tells day from night for Mahabhagya. */
  ascendant?: number
  gender?: BirthInput["gender"]
}

/** The prevailing Nabhasa yoga: [id, name, number in the book, gives]. */
type Shape = [id: string, name: string, no: string, gives: string]
const AKRITI: { shape: Shape; sets: number[][]; rule: string }[] = [
  { shape: ["gada", "Gada", "85", "wealth, religious merit"], sets: [[1, 4], [4, 7], [7, 10], [1, 10]], rule: "All seven planets in two neighbouring kendras, both occupied" },
  { shape: ["sakata", "Sakata", "86", "hard work, modest means"], sets: [[1, 7]], rule: "All seven planets in the 1st and 7th, both occupied" },
  { shape: ["vihaga", "Vihaga", "87", "travel"], sets: [[4, 10]], rule: "All seven planets in the 4th and 10th, both occupied" },
  { shape: ["sringhataka", "Sringhataka", "90", "happiness in later life"], sets: [[1, 5, 9]], rule: "All seven planets in the 1st, 5th and 9th, all occupied" },
  { shape: ["hala", "Hala", "91", "farming, hard work"], sets: [[2, 6, 10], [3, 7, 11], [4, 8, 12]], rule: "All seven planets in one set of trines that leaves out the Lagna (2-6-10, 3-7-11 or 4-8-12), all occupied" },
  { shape: ["kamala", "Kamala", "92", "respect, fame, good character"], sets: [KENDRA], rule: "All seven planets in the four kendras, all occupied" },
  { shape: ["vapee", "Vapee", "93", "savings"], sets: [[2, 5, 8, 11], [3, 6, 9, 12]], rule: "All seven planets in the four panapharas (2, 5, 8, 11) or the four apoklimas (3, 6, 9, 12), all occupied" },
  { shape: ["yupa", "Yupa", "75", "generosity, self-control, charity"], sets: [[1, 2, 3, 4]], rule: "All seven planets in the four houses from the 1st, all occupied" },
  { shape: ["ishu", "Ishu", "76", "command"], sets: [[4, 5, 6, 7]], rule: "All seven planets in the four houses from the 4th, all occupied" },
  { shape: ["sakti", "Sakti", "77", "slow progress, modest means"], sets: [[7, 8, 9, 10]], rule: "All seven planets in the four houses from the 7th, all occupied" },
  { shape: ["danda", "Danda", "78", "distance from family"], sets: [[10, 11, 12, 1]], rule: "All seven planets in the four houses from the 10th, all occupied" },
  { shape: ["nav", "Nav", "79", "fame, thrift, work linked with water"], sets: [[1, 2, 3, 4, 5, 6, 7]], rule: "The seven planets one in each of the seven houses from the 1st" },
  { shape: ["kuta", "Kuta", "80", "a rough road, life in remote places"], sets: [[4, 5, 6, 7, 8, 9, 10]], rule: "The seven planets one in each of the seven houses from the 4th" },
  { shape: ["chhatra", "Chhatra", "81", "happiness early and late in life, a steady mind"], sets: [[7, 8, 9, 10, 11, 12, 1]], rule: "The seven planets one in each of the seven houses from the 7th" },
  { shape: ["chapa-nabhasa", "Chapa", "82", "courage, happiness early and late in life"], sets: [[10, 11, 12, 1, 2, 3, 4]], rule: "The seven planets one in each of the seven houses from the 10th" },
  {
    shape: ["ardha-chandra", "Ardha Chandra", "83", "good looks, happiness"],
    sets: [2, 3, 5, 6, 8, 9, 11, 12].map((h) => Array.from({ length: 7 }, (_, i) => ((h - 1 + i) % 12) + 1)),
    rule: "The seven planets one in each of seven houses in a row, starting from a house that is not a kendra",
  },
  { shape: ["chakra", "Chakra", "84", "respect, command, large earnings"], sets: [[1, 3, 5, 7, 9, 11]], rule: "All seven planets in the six odd houses, all occupied" },
  { shape: ["samudra", "Samudra", "94", "high position, enjoyment"], sets: [[2, 4, 6, 8, 10, 12]], rule: "All seven planets in the six even houses, all occupied" },
]
const ASHRAYA: Shape[] = [
  ["rajju", "Rajju", "102", "travel, earning far from home"],
  ["musala", "Musala", "103", "wealth, learning, a steady mind"],
  ["nala", "Nala", "104", "shrewdness, low spirits at times"],
]
const SANKHYA: Record<number, Shape> = {
  1: ["gola", "Gola", "101", "a hard start, modest means"],
  2: ["yuga", "Yuga", "100", "standing apart from others, modest means"],
  3: ["sula", "Sula", "99", "courage, modest means"],
  4: ["kedara", "Kedara", "98", "farming, helpfulness to others"],
  5: ["pasa", "Pasa", "97", "wealth, many friends"],
  6: ["damini", "Damini", "96", "charity, helpfulness to others"],
  7: ["vallaki", "Vallaki", "95", "many friends, love of music, learning, fame"],
}

/** Malika by the house it starts from (33–44); the harsher readings are softened. */
const MALIKA_GIVES = [
  "command, wealth", "great wealth, determination", "leadership, wealth", "charity, wealth", "religious merit, fame", "thrift",
  "influence, charm", "modest means", "religious merit, influence", "respect, good character", "charm", "generosity, respect",
]

const read = (gives: string) => `Traditionally read for ${gives}.`
/** The partners differ by lord (combinations 122–132), so the rule names those of this chart. */
const partnerRule = (rule: string, partners?: readonly PlanetId[]) => (partners ? `${rule}: ${partners.join(", ")}` : rule)
const book = (no: string) => `Three Hundred Important Combinations, no. ${no}`

export function detectBookYogas(asc: number, planets: readonly PlanetPosition[], options: BookYogaOptions = {}): Yoga[] {
  const p = Object.fromEntries(planets.map((x) => [x.id, x])) as Record<PlanetId, PlanetPosition>
  const sign = (id: PlanetId) => p[id].sign
  const house = (id: PlanetId) => houseFrom(asc, sign(id))
  const lord = (h: number): SevenPlanet => SIGNS[(asc + h - 1) % 12].lord as SevenPlanet
  const signLord = (id: PlanetId): SevenPlanet => SIGNS[sign(id)].lord as SevenPlanet
  /** Lord of the navamsa a planet occupies. */
  const navamsaLord = (id: PlanetId): SevenPlanet => SIGNS[vargaSign(p[id].longitude, 9)].lord as SevenPlanet
  const exalted = (id: SevenPlanet) => EXALTATION[id].sign === sign(id)
  const debilitated = (id: SevenPlanet) => (EXALTATION[id].sign + 6) % 12 === sign(id)
  const ownOrExalted = (id: SevenPlanet) => signLord(id) === id || exalted(id)
  const friendly = (id: SevenPlanet) => ownOrExalted(id) || NATURAL_RELATIONS[id][signLord(id)] === "friend"
  const strong = (id: SevenPlanet) => friendly(id) && !p[id].combust
  const together = (...ids: PlanetId[]) => ids.every((x) => sign(x) === sign(ids[0]))
  const from = (a: PlanetId, b: PlanetId) => houseFrom(sign(a), sign(b))
  const mutualKendra = (...ids: PlanetId[]) => ids.every((a) => ids.every((b) => KENDRA.includes(from(a, b))))
  const exchange = (a: SevenPlanet, b: SevenPlanet) => a !== b && signLord(a) === b && signLord(b) === a
  const aspects = (a: PlanetId, b: PlanetId) => fullAspect(a, sign(a), sign(b))
  const linked = (a: PlanetId, b: PlanetId) => together(a, b) || aspects(a, b)
  const where = (id: PlanetId) => `${id} in ${SIGNS[sign(id)].name} (house ${house(id)})`
  const uniq = <T,>(xs: T[]) => Array.from(new Set(xs))
  const distinct = (...ids: PlanetId[]) => new Set(ids).size === ids.length

  const [l1, l2, l4, l5, l6, l7, l9, l10, l11] = [1, 2, 4, 5, 6, 7, 9, 10, 11].map(lord)
  const out: Yoga[] = []
  type Extra = Partial<Pick<YogaSpec, "status" | "evidence" | "source">>
  const add = (id: string, name: string, no: string, category: Yoga["category"], present: boolean, gives: string, rule: string, ids: PlanetId[], extra: Extra = {}) =>
    out.push(yoga({ id, name, category, present, description: read(gives), planets: uniq(ids), rule, source: book(no), evidence: uniq(ids).map(where), ...extra }))
  const reading: Extra = { status: "requires-validation" }

  // ---- 8–15: patterns of benefics and angles
  const angles = KENDRA.map((h) => SEVEN.filter((x) => house(x) === h))
  add("chatussagara", "Chatussagara", "8", "other", angles.every((x) => x.length > 0), "fame, long life, wealth",
    "All four kendras (1, 4, 7, 10) occupied, counting the seven planets", angles.flat())
  const upachaya = (h: (x: PlanetId) => number) => BENEFICS.every((x) => [3, 6, 10, 11].includes(h(x)))
  add("vasumathi", "Vasumathi", "9", "dhana", upachaya(house) || upachaya((x) => from("Moon", x)), "wealth, independence",
    "Mercury, Jupiter and Venus all in the 3rd, 6th, 10th or 11th from the Lagna, or all from the Moon", BENEFICS)
  add("rajalakshana", "Rajalakshana", "10", "raja", [...BENEFICS, "Moon" as const].every((x) => KENDRA.includes(house(x))), "charm, good character, respect",
    "Jupiter, Venus, Mercury and the Moon all in kendras from the Lagna", [...BENEFICS, "Moon"])
  add("parvata", "Parvata", "14", "raja",
    BENEFICS.every((x) => KENDRA.includes(house(x))) && ![...MALEFICS, "Rahu" as const, "Ketu" as const].some((x) => [6, 8].includes(house(x))),
    "wealth, generosity, good humour, leadership", "Mercury, Jupiter and Venus in kendras, with no malefic in the 6th or 8th", BENEFICS)
  add("kahala", "Kahala", "15", "raja", l4 !== l9 && mutualKendra(l4, l9) && strong(l1), "courage, determination, command",
    "Lords of the 4th and 9th in kendras from each other, and the Lagna lord strong (own, exaltation or friendly sign, not combust)", [l4, l9, l1], reading)

  // ---- 25–32
  const { ascendant, gender } = options
  const day = ascendant === undefined ? null : norm360(p.Sun.longitude - ascendant) >= 180
  const pillars = [asc, sign("Sun"), sign("Moon")]
  add("mahabhagya", "Mahabhagya", "25", "raja",
    (gender === "male" && day === true && pillars.every((s) => s % 2 === 0)) || (gender === "female" && day === false && pillars.every((s) => s % 2 === 1)),
    "good character, generosity, fame, long life",
    "For a man born by day, the Lagna, Sun and Moon all in odd signs; for a woman born by night, all in even signs", ["Sun", "Moon"],
    // The book leaves out "born by day" for a man; Phaladeepika states it.
    { source: "Phaladeepika 6.14–6.16" })
  const moonLord = signLord("Moon")
  const inLagna = SEVEN.filter((x) => house(x) === 1 && strong(x))
  add("pushkala", "Pushkala", "26", "dhana",
    together("Moon", l1) && (KENDRA.includes(house(moonLord)) || friendly(moonLord)) && fullAspect(moonLord, sign(moonLord), asc) && inLagna.length > 0,
    "wealth, pleasant speech, fame, respect",
    "The Moon with the Lagna lord; the lord of the Moon's sign in a kendra or a friendly sign and aspecting the Lagna; a strong planet in the Lagna", ["Moon", l1, moonLord, ...inLagna], reading)
  const g = navamsaLord(l10)
  add("gauri", "Gauri", "28", "raja", exalted(g) && house(g) === 10 && together(g, l1), "a respected family, land, charity",
    "The lord of the navamsa held by the 10th lord is exalted in the 10th together with the Lagna lord", [l10, g, l1])
  const bharathi = [l2, l5, l11].map(navamsaLord).filter((x) => x !== l9 && exalted(x) && together(x, l9))
  add("bharathi", "Bharathi", "29", "other", bharathi.length > 0, "learning, fame, love of music, religious merit",
    "The lord of the navamsa held by the 2nd, 5th or 11th lord is exalted and joined with the 9th lord", bharathi.length ? [...bharathi, l9] : [l9])
  add("kusuma", "Kusuma", "30", "raja", house("Jupiter") === 1 && house("Moon") === 7 && house("Sun") === 2, "high position, helpfulness to others",
    "Jupiter in the Lagna, the Moon in the 7th and the Sun in the 2nd", ["Jupiter", "Moon", "Sun"])
  add("chapa", "Chapa", "31", "raja", exalted(l1) && exchange(l4, l10), "care of public or other people's money, wealth",
    "The Lagna lord exalted, and the lords of the 4th and 10th in each other's signs", [l1, l4, l10])

  // ---- 33–44 Malika: seven planets, seven houses in a row
  const occupied = uniq(SEVEN.map(house))
  const start = occupied.length === 7 ? Array.from({ length: 12 }, (_, i) => i + 1).find((h) => Array.from({ length: 7 }, (_, i) => ((h - 1 + i) % 12) + 1).every((x) => occupied.includes(x))) : undefined
  add("malika", "Malika", "33–44", "raja", start !== undefined, start ? MALIKA_GIVES[start - 1] : "leadership, wealth",
    "The seven planets one in each of seven houses in a row; the house it starts from colours the result", start ? SEVEN : [],
    start ? { evidence: [`The row starts from house ${start}`, ...SEVEN.map(where)] } : {})

  // ---- 45–74
  add("sankha", "Sankha", "45", "other", mutualKendra(l5, l6) && strong(l1), "comfort, generosity, land, long life",
    "Lords of the 5th and 6th in kendras from each other, and the Lagna lord strong (own, exaltation or friendly sign, not combust)", [l5, l6, l1], reading)
  add("bheri", "Bheri", "46", "raja", mutualKendra("Venus", "Jupiter", l1) && strong(l9), "good health, several sources of income, happiness",
    "Venus, Jupiter and the Lagna lord in kendras from each other, and the 9th lord strong (own, exaltation or friendly sign, not combust)", ["Venus", "Jupiter", l1, l9], reading)
  const drums = SEVEN.filter((x) => exalted(x)).map((x) => [x, navamsaLord(x)] as const).filter(([, n]) => KENDRA_TRIKONA.includes(house(n)) && friendly(n))
  add("mridanga", "Mridanga", "48", "raja", drums.length > 0 && strong(l1), "respect from people in power, fame, influence",
    "The lord of the navamsa held by an exalted planet is in a kendra or trikona in its own, exaltation or friendly sign, and the Lagna lord is strong", [...drums.flat(), l1], reading)
  const third = [l1, l10].find((x) => x !== "Mercury" && KENDRA.includes(from(x, "Mercury")))
  add("brahma", "Brahma", "65", "other",
    l9 !== "Jupiter" && l11 !== "Venus" && KENDRA.includes(from(l9, "Jupiter")) && KENDRA.includes(from(l11, "Venus")) && third !== undefined,
    "learning, respect, charity, long life",
    "Jupiter in a kendra from the 9th lord, Venus in a kendra from the 11th lord, and Mercury in a kendra from the lord of the Lagna or the 10th", ["Jupiter", l9, "Venus", l11, "Mercury", ...(third ? [third] : [])])
  add("indra", "Indra", "66", "raja", exchange(l5, l11) && house("Moon") === 5, "courage, lasting fame",
    "Lords of the 5th and 11th in each other's signs, with the Moon in the 5th", [l5, l11, "Moon"])
  add("ravi", "Ravi", "67", "raja", house("Sun") === 10 && distinct(l10, "Sun", "Saturn") && house(l10) === 3 && together(l10, "Saturn"), "learning, fame, respect from people in power",
    "The Sun in the 10th, and the 10th lord with Saturn in the 3rd", ["Sun", l10, "Saturn"])
  add("go", "Go Yoga", "69", "dhana", sign("Jupiter") === 8 && p.Jupiter.longitude < 253 && together("Jupiter", l2) && exalted(l1), "wealth, a respected family",
    "Jupiter in the first 13° of Sagittarius (its moolatrikona) with the 2nd lord, and the Lagna lord exalted", ["Jupiter", l2, l1])
  const trine = (a: PlanetId, b: PlanetId) => [5, 9].includes(from(a, b))
  add("trilochana", "Trilochana", "71", "raja", trine("Sun", "Moon") && trine("Sun", "Mars") && trine("Moon", "Mars"), "great wealth, intelligence, success over opponents",
    "The Sun, the Moon and Mars in the 5th or 9th from each other", ["Sun", "Moon", "Mars"])
  add("jaya", "Jaya", "73", "raja", debilitated(l6) && exalted(l10), "success, happiness, long life", "The 6th lord debilitated and the 10th lord exalted", [l6, l10])

  // ---- 75–106 Nabhasa: one prevails. Akriti first; then a single sign; then Ashraya and Dala; Sankhya only when no other is formed (pp. 114, 125–126)
  const shape = AKRITI.find((a) => a.sets.some((s) => s.length === occupied.length && s.every((h) => occupied.includes(h))))
  const signs = uniq(SEVEN.map(sign))
  const quality = signs[0] % 3
  const inKendra = (x: PlanetId) => KENDRA.includes(house(x))
  const nabhasa = ([id, name, no, gives]: Shape, rule: string) => add(`nabhasa-${id}`, `${name} (Nabhasa)`, no, "other", true, gives, rule, SEVEN)
  if (shape) nabhasa(shape.shape, shape.rule)
  else if (signs.length > 1 && signs.every((s) => s % 3 === quality)) nabhasa(ASHRAYA[quality], ["All seven planets in movable signs", "All seven planets in fixed signs", "All seven planets in dual signs"][quality])
  else if (signs.length > 1 && BENEFICS.every(inKendra) && !MALEFICS.some(inKendra)) nabhasa(["srik", "Srik", "105", "comfort, vehicles, enjoyment"], "Mercury, Jupiter and Venus in kendras, with the Sun, Mars and Saturn outside them")
  else if (signs.length > 1 && MALEFICS.every(inKendra) && !BENEFICS.some(inKendra)) nabhasa(["sarpa", "Sarpa", "106", "hardship, dependence on others"], "The Sun, Mars and Saturn in kendras, with Mercury, Jupiter and Venus outside them")
  else nabhasa(SANKHYA[signs.length], signs.length === 1 ? "All seven planets in one sign" : `The seven planets spread over ${signs.length} signs, with no other Nabhasa yoga formed`)

  // ---- 107–113
  add("duryoga", "Duryoga", "107", "dosha", [6, 8, 12].includes(house(l10)), "effort that is slow to be rewarded, work away from home",
    "The 10th lord in the 6th, 8th or 12th", [l10])
  add("daridra", "Daridra", "108", "dosha", [6, 8, 12].includes(house(l11)), "strain over money",
    "The 11th lord in the 6th, 8th or 12th", [l11])
  const comfort = uniq<SevenPlanet>([l1, "Jupiter", "Venus"])
  add("sareera-soukhya", "Sareera Soukhya", "112", "other", comfort.every(inKendra), "long life, wealth, good health",
    "The Lagna lord, Jupiter and Venus all in kendras", comfort)
  const gaze = BENEFICS.filter((x) => x !== l1 && aspects(x, l1))
  add("dehapushti", "Dehapushti", "113", "other", sign(l1) % 3 === 0 && gaze.length > 0, "a well-built body, happiness, wealth",
    "The Lagna lord in a movable sign, aspected by Mercury, Jupiter or Venus", [l1, ...gaze])

  // ---- 122–147: wealth. For 146 the book says "a number of planets"; three is this engine's reading
  const in5 = (x: PlanetId) => house(x) === 5
  const in11 = (...ids: PlanetId[]) => ids.every((x) => house(x) === 11)
  const fifth: Partial<Record<SevenPlanet, [string, PlanetId[]]>> = {
    Venus: ["122", ["Saturn"]], Mercury: ["123", ["Moon", "Mars"]], Saturn: ["124", ["Mercury", "Mars"]], Sun: ["125", ["Jupiter", "Moon"]], Jupiter: ["126", ["Mars", "Moon"]],
  }
  const f = fifth[l5]
  add("dhana-fifth", "Dhana (5th and 11th)", f?.[0] ?? "122–126", "dhana", !!f && in5(l5) && in11(...f[1]), "great wealth",
    partnerRule("The 5th lord in its own sign in the 5th, and its set partners in the 11th", f?.[1]), f ? [l5, ...f[1]] : [l5])
  const partners: Partial<Record<SevenPlanet, [string, SevenPlanet[]]>> = {
    Sun: ["127", ["Mars", "Jupiter"]], Moon: ["128", ["Mars", "Jupiter"]], Mars: ["129", ["Moon", "Venus", "Saturn"]],
    Mercury: ["130", ["Venus", "Saturn"]], Jupiter: ["131", ["Mercury", "Mars"]], Venus: ["132", ["Mercury", "Saturn"]],
  }
  const w = partners[l1]
  add("dhana-lagna", "Dhana (Lagna lord)", w?.[0] ?? "127–132", "dhana", !!w && house(l1) === 1 && w[1].every((x) => linked(x, l1)), "great wealth",
    partnerRule("The Lagna lord in the Lagna, joined or aspected by its set partners", w?.[1]), w ? [l1, ...w[1]] : [l1])
  add("bahudravyarjana", "Bahudravyarjana", "133", "dhana", distinct(l1, l2, l11) && house(l1) === 2 && house(l2) === 11 && house(l11) === 1, "large earnings, savings",
    "The Lagna lord in the 2nd, the 2nd lord in the 11th and the 11th lord in the Lagna", [l1, l2, l11])
  const withExalted = SEVEN.filter((x) => x !== l2 && exalted(x) && together(x, l2))
  add("swaveeryaddhana", "Swaveeryaddhana", "136", "dhana", BENEFICS.includes(l2) && (exalted(l2) || withExalted.length > 0), "wealth by one's own effort",
    "The 2nd lord a natural benefic (Mercury, Jupiter or Venus), in its exaltation sign or joined with an exalted planet", [l2, ...withExalted], reading)
  const helper = BENEFICS.filter((x) => x !== l1 && x !== l2 && together(x, l1))
  const host = signLord(l1)
  add("anthyavayasi-dhana", "Anthyavayasi Dhana", "138", "dhana", together(l1, l2) && helper.length > 0 && house(host) === 1 && strong(host), "wealth later in life",
    "The lords of the Lagna and the 2nd together with a natural benefic, and the lord of that sign strong in the Lagna", [l1, l2, ...helper, host], reading)
  const n1 = navamsaLord(l1)
  add("balya-dhana", "Balya Dhana", "139", "dhana", l2 !== l10 && together(l2, l10) && inKendra(l2) && aspects(n1, l2), "wealth early in life",
    "The 2nd and 10th lords together in a kendra, aspected by the lord of the navamsa held by the Lagna lord", [l2, l10, n1])
  const kind = BENEFICS.filter((x) => x !== l1 && x !== l2 && aspects(x, l1))
  add("bhratru-dhana", "Bhratrumooladdhana", "140", "dhana", together(l1, l2) && house(l1) === 3 && kind.length > 0, "wealth through brothers and sisters",
    "The lords of the Lagna and the 2nd in the 3rd, aspected by a benefic", [l1, l2, ...kind])
  add("matru-dhana", "Matrumooladdhana", "142", "dhana", l2 !== l4 && linked(l4, l2), "wealth through the mother or land",
    "The 2nd lord joined or aspected by the 4th lord", [l2, l4])
  add("kalatra-dhana", "Kalatramooladdhana", "145", "dhana", l2 !== l7 && strong(l2) && strong(l1) && linked(l7, l2) && (l2 === "Venus" || linked("Venus", l2)), "wealth through marriage",
    "The 2nd lord strong and joined or aspected by the 7th lord and Venus, with the Lagna lord strong", [l2, l7, "Venus", l1], reading)
  const second = SEVEN.filter((x) => house(x) === 2)
  add("amaranantha-dhana", "Amaranantha Dhana", "146", "dhana", second.length >= 3 && ownOrExalted(l2) && ownOrExalted("Jupiter"), "wealth that lasts through life",
    "Three or more of the seven planets in the 2nd, with the 2nd lord and Jupiter in their own or exaltation signs", [...second, l2, "Jupiter"], reading)
  add("ayatna-dhana", "Ayatnaddhanalabha", "147", "dhana", exchange(l1, l2), "wealth that comes easily",
    "The lords of the Lagna and the 2nd in each other's signs", [l1, l2])
  const voice = BENEFICS.filter((x) => x !== l2 && together(x, l2))
  add("vagmi", "Vagmi", "158", "other", (KENDRA_TRIKONA.includes(house(l2)) && voice.length > 0) || (l2 !== "Jupiter" && exalted(l2) && together(l2, "Jupiter")), "eloquence",
    "The 2nd lord with a natural benefic in a kendra or trikona, or exalted and joined with Jupiter", [l2, ...voice])

  return out
}

/** All yogas of a chart. A chart saved before these were added gets them worked out from its own positions. */
export function yogasOf(chart: Pick<BirthChart, "yogas" | "planets" | "ascendant"> & { input?: Partial<BirthInput> }): Yoga[] {
  if (chart.yogas.some((y) => y.id === "chatussagara")) return chart.yogas
  return [...chart.yogas, ...detectBookYogas(chart.ascendant.sign, chart.planets, { ascendant: chart.ascendant.longitude, gender: chart.input?.gender })]
}
