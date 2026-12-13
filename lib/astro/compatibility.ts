/**
 * Marriage reading of two birth charts, reported beside the 36-point Ashtakoota (matching.ts)
 * and never added to it: Mangal dosha, Nadi and Bhakoot exceptions, the seventh house and its
 * lord, Venus, Jupiter, the Navamsha, and how each chart falls on the other.
 *
 * Every statement is a `Finding` with the rule's source. `source: null` means the rule is common
 * practice that no text was checked for; the report says so. There is no overall score: the texts
 * give none. Wording is deliberately milder than the verses, which speak of the death of a spouse.
 *
 * Sources: BPHS = Brihat Parashara Hora Shastra, tr. R. Santhanam (18 the seventh house, 29 bhava
 * padas, 80 women's horoscopes); Phaladeepika, tr. V. Subrahmanya Sastri, ch. 10 (the seventh
 * house) and 2.27 (benefics); Narada Purana 56.34 (marriage).
 */
import { EXALTATION, NATURAL_RELATIONS, SIGNS, type PlanetId, type SevenPlanet } from "./constants"
import type { MatchResult } from "./matching"
import { houseFrom } from "./math"
import type { BirthChart, Dignity, PlanetPosition } from "./types"
import { vargaSign } from "./varga"
import { beneficMap } from "./yogas"

/** good: supports the marriage; hard: asks for care; note: neither. */
export type Tone = "good" | "hard" | "note"
export interface Finding {
  id: string
  tone: Tone
  text: string
  source: string | null
}

export interface PlanetReading {
  planet: SevenPlanet
  sign: string
  house: number
  degree: number
  dignity: Dignity
  combust: boolean
  retrograde: boolean
  with: PlanetId[]
  aspectedBy: PlanetId[]
  /** Sign and dignity in the Navamsha. */
  navamsha: { sign: string; dignity: Dignity }
  findings: Finding[]
}

export interface PersonReading {
  seventh: { sign: string; lord: SevenPlanet; occupants: PlanetId[]; aspectedBy: PlanetId[]; lordReading: PlanetReading; findings: Finding[] }
  venus: PlanetReading
  jupiter: PlanetReading
  navamsha: { lagna: string; seventhSign: string; seventhLord: SevenPlanet; seventhLordSign: string; occupants: PlanetId[]; vargottama: string[]; findings: Finding[] }
  manglik: {
    /** Mars in 1, 2, 4, 7, 8 or 12 from the Lagna or the Moon (the engine's convention, K4). */
    present: boolean
    from: ("Lagna" | "Moon" | "Venus")[]
    marsHouse: number
    marsSign: string
    /** The narrower yoga of BPHS 80.47: 4, 7, 8 or 12 from the Lagna, no benefic with or aspecting Mars. */
    bphs: boolean
    findings: Finding[]
  }
}

export interface DoshaException {
  text: string
  applies: boolean
  source: string | null
}

export interface Compatibility {
  boy: PersonReading
  girl: PersonReading
  manglik: Finding[]
  nadi: { present: boolean; exceptions: DoshaException[] }
  bhakoot: { present: boolean; pair: string | null; exceptions: DoshaException[] }
  navamsha: Finding[]
  mutual: Finding[]
}

const BPHS = (v: string) => `BPHS ${v}`
const PD = (v: string) => `Phaladeepika ${v}`
const ORD = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`
const list = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`)
const STRONG: readonly Dignity[] = ["exalted", "moolatrikona", "own"]
const WEAK: readonly Dignity[] = ["debilitated", "enemy"]
const isNode = (id: PlanetId) => id === "Rahu" || id === "Ketu"
const signOf = (i: number) => SIGNS[((i % 12) + 12) % 12]

/** Dignity from the sign alone, for divisional charts, where there are no degrees. */
export function signDignity(planet: SevenPlanet, sign: number): Dignity {
  if (EXALTATION[planet].sign === sign) return "exalted"
  if ((EXALTATION[planet].sign + 6) % 12 === sign) return "debilitated"
  const lord = SIGNS[sign].lord
  return lord === planet ? "own" : NATURAL_RELATIONS[planet][lord]
}

/** A chart with the lookups the rules need. Aspects of Rahu and Ketu are left out: the cited texts give them none. */
function view(chart: BirthChart) {
  const at = Object.fromEntries(chart.planets.map((p) => [p.id, p])) as Record<PlanetId, PlanetPosition>
  const benefic = beneficMap(chart.planets)
  const asc = chart.ascendant.sign
  const aspectsOn = (sign: number) => chart.aspects.filter((a) => a.toSign === sign && !isNode(a.from)).map((a) => a.from)
  const inSign = (sign: number) => chart.planets.filter((p) => p.sign === sign).map((p) => p.id)
  const lordOf = (house: number) => signOf(asc + house - 1).lord
  /** Planets joined to this one, and those aspecting it. */
  const around = (id: PlanetId) => ({ with: inSign(at[id].sign).filter((x) => x !== id), aspectedBy: aspectsOn(at[id].sign) })
  const hemmed = (sign: number) => [1, 11].every((d) => inSign((sign + d) % 12).some((x) => !benefic[x]))
  return { chart, at, benefic, asc, aspectsOn, inSign, lordOf, around, hemmed }
}
type View = ReturnType<typeof view>

function readPlanet(v: View, id: SevenPlanet, findings: Finding[]): PlanetReading {
  const p = v.at[id]
  const d9 = vargaSign(p.longitude, 9)
  return {
    planet: id,
    sign: p.signName,
    house: p.house,
    degree: p.degree,
    dignity: p.dignity,
    combust: p.combust,
    retrograde: p.retrograde,
    ...v.around(id),
    navamsha: { sign: SIGNS[d9].name, dignity: signDignity(id, d9) },
    findings,
  }
}

function readSeventh(v: View): PersonReading["seventh"] {
  const sign = (v.asc + 6) % 12
  const lord = v.lordOf(7)
  const p = v.at[lord]
  const { with: company, aspectedBy } = v.around(lord)
  const occupants = v.inSign(sign)
  const aspects = v.aspectsOn(sign)
  const f: Finding[] = []

  const strong = STRONG.includes(p.dignity)
  const hardHouse = [6, 8, 12].includes(p.house)
  const weak = [WEAK.includes(p.dignity) && (p.dignity === "enemy" ? "in an enemy's sign" : "debilitated"), p.combust && "combust"].filter((x): x is string => !!x)
  if (strong) f.push({ id: "lord-strong", tone: "good", text: `${lord}, lord of the 7th, is ${p.dignity === "exalted" ? "exalted" : "in its own sign"}: happiness through marriage.`, source: BPHS("18.1") })
  else if (hardHouse) f.push({ id: "lord-hard-house", tone: "hard", text: `${lord}, lord of the 7th, is in the ${ORD(p.house)} house: the partner's wellbeing needs attention.`, source: BPHS("18.2") })
  if (weak.length) f.push({ id: "lord-weak", tone: "hard", text: `${lord}, lord of the 7th, is ${list(weak)}: the marriage needs extra care.`, source: `${BPHS("18.4–5")}; ${PD("10.4")}` })

  const helpers = [...new Set([...company, ...aspectedBy])].filter((x) => v.benefic[x])
  if (helpers.length && !weak.length && !hardHouse) f.push({ id: "lord-helped", tone: "good", text: `${lord}, lord of the 7th, is supported by ${list(helpers)}.`, source: BPHS("18.4–5") })
  const harm = company.filter((x) => !v.benefic[x])
  if (harm.length) f.push({ id: "lord-afflicted", tone: "hard", text: `${lord}, lord of the 7th, is joined by ${list(harm)}.`, source: `${BPHS("18.16")}; ${PD("10.4")}` })

  // A malefic that owns the 7th does it good there (10.6); a benefic that owns the 6th, 8th or 12th doesn't.
  const spoiling = [6, 8, 12].map(v.lordOf)
  const goodIn = occupants.filter((x) => x === lord || (v.benefic[x] && !spoiling.includes(x as SevenPlanet)))
  const badIn = occupants.filter((x) => x !== lord && !v.benefic[x])
  if (goodIn.length) f.push({ id: "seventh-benefic", tone: "good", text: `${list(goodIn)} in the 7th house ${goodIn.length > 1 ? "support" : "supports"} the marriage.`, source: PD("10.6") })
  if (badIn.length) f.push({ id: "seventh-malefic", tone: "hard", text: `${list(badIn)} in the 7th house ${badIn.length > 1 ? "bring" : "brings"} strain to partnership.`, source: `${BPHS("18.16")}; ${PD("10.4")}` })
  const ninth = v.lordOf(9)
  const goodAspect = aspects.filter((x) => v.benefic[x] || x === lord || x === ninth)
  const badAspect = aspects.filter((x) => !goodAspect.includes(x))
  if (goodAspect.length) f.push({ id: "seventh-good-aspect", tone: "good", text: `${list(goodAspect)} ${goodAspect.length > 1 ? "aspect" : "aspects"} the 7th house and ${goodAspect.length > 1 ? "protect" : "protects"} it.`, source: PD("10.1") })
  if (badAspect.length) f.push({ id: "seventh-malefic-aspect", tone: "hard", text: `${list(badAspect)} ${badAspect.length > 1 ? "aspect" : "aspects"} the 7th house.`, source: PD("10.4") })
  if (v.hemmed(sign)) f.push({ id: "seventh-hemmed", tone: "hard", text: "The 7th house has malefics on both sides (the 6th and 8th houses).", source: PD("10.4") })

  const trio = [...new Set([2, 7, 12].map(v.lordOf))]
  if (trio.every((x) => [1, 4, 5, 7, 9, 10].includes(v.at[x].house) && v.aspectsOn(v.at[x].sign).includes("Jupiter")))
    f.push({ id: "jupiter-on-lords", tone: "good", text: "Jupiter aspects the lords of the 2nd, 7th and 12th, all in kendras or trikonas.", source: PD("10.10") })

  const pada = (house: number) => v.chart.arudhas?.find((a) => a.house === house)?.sign
  const [a1, a7] = [pada(1), pada(7)]
  if (a1 !== undefined && a7 !== undefined) {
    const d = houseFrom(a1, a7)
    if ([1, 4, 5, 7, 9, 10].includes(d)) f.push({ id: "padas-agree", tone: "good", text: "The padas of the Lagna and the 7th are in a kendra or trikona from each other: amity between the couple.", source: BPHS("29.30–37") })
    else if ([6, 8, 12].includes(d)) f.push({ id: "padas-clash", tone: "hard", text: `The pada of the 7th is ${ORD(d)} from the pada of the Lagna: differences between the couple.`, source: BPHS("29.30–37") })
  }
  return { sign: SIGNS[sign].name, lord, occupants, aspectedBy: aspects, lordReading: readPlanet(v, lord, []), findings: f }
}

function readVenus(v: View): PlanetReading {
  const p = v.at.Venus
  const { with: company, aspectedBy } = v.around("Venus")
  const f: Finding[] = []
  if (STRONG.includes(p.dignity)) f.push({ id: "venus-strong", tone: "good", text: `Venus is ${p.dignity === "exalted" ? "exalted" : "in its own sign"}: warmth and harmony come easily.`, source: null })
  const weak = [p.dignity === "debilitated" && "debilitated", p.combust && "combust"].filter(Boolean) as string[]
  if (weak.length) f.push({ id: "venus-weak", tone: "hard", text: `Venus is ${weak.join(" and ")}: affection may need conscious effort.`, source: null })
  const harm = [...new Set([...company, ...aspectedBy])].filter((x) => !v.benefic[x])
  if (harm.length) f.push({ id: "venus-afflicted", tone: "hard", text: `Venus is joined or aspected by ${list(harm)}.`, source: PD("10.1–2") })
  if (v.hemmed(p.sign)) f.push({ id: "venus-hemmed", tone: "hard", text: "Venus has malefics in the signs on both sides.", source: PD("10.1–2") })
  if ([4, 8, 12].every((h) => v.inSign((p.sign + h - 1) % 12).some((x) => !v.benefic[x]))) f.push({ id: "venus-surrounded", tone: "hard", text: "Malefics occupy the 4th, 8th and 12th from Venus.", source: PD("10.1–2") })
  if (aspectedBy.includes("Jupiter") || company.includes("Jupiter")) f.push({ id: "venus-jupiter", tone: "good", text: `Jupiter ${company.includes("Jupiter") ? "joins" : "aspects"} Venus.`, source: null })
  return readPlanet(v, "Venus", f)
}

function readJupiter(v: View): PlanetReading {
  const p = v.at.Jupiter
  const f: Finding[] = []
  if (STRONG.includes(p.dignity)) f.push({ id: "jupiter-strong", tone: "good", text: `Jupiter is ${p.dignity === "exalted" ? "exalted" : "in its own sign"}: wisdom and goodwill in the marriage.`, source: null })
  const weak = [p.dignity === "debilitated" && "debilitated", p.combust && "combust"].filter(Boolean) as string[]
  if (weak.length) f.push({ id: "jupiter-weak", tone: "hard", text: `Jupiter is ${weak.join(" and ")}: its protection is weaker.`, source: null })
  const lord = v.lordOf(7)
  if (lord !== "Jupiter" && v.around(lord).aspectedBy.includes("Jupiter")) f.push({ id: "jupiter-on-lord", tone: "good", text: `Jupiter aspects ${lord}, lord of the 7th.`, source: BPHS("18.4–5") })
  return readPlanet(v, "Jupiter", f)
}

function readNavamsha(v: View): PersonReading["navamsha"] {
  const d9 = (id: PlanetId) => vargaSign(v.at[id].longitude, 9)
  const lagna = vargaSign(v.chart.ascendant.longitude, 9)
  const seventh = (lagna + 6) % 12
  const d9Lord = SIGNS[seventh].lord
  const f: Finding[] = []
  // The birth chart's 7th lord and Venus, judged again in the Navamsha.
  for (const id of new Set<SevenPlanet>([v.lordOf(7), "Venus"])) {
    const dignity = signDignity(id, d9(id))
    const what = id === v.lordOf(7) ? `${id}, the birth chart's 7th lord,` : id
    if (dignity === "exalted" || dignity === "own") f.push({ id: `d9-${id}-strong`, tone: "good", text: `${what} is ${dignity === "own" ? "in its own sign" : "exalted"} in the Navamsha.`, source: null })
    if (dignity === "debilitated") f.push({ id: `d9-${id}-weak`, tone: "hard", text: `${what} is debilitated in the Navamsha.`, source: null })
  }
  const vargottama = [...(lagna === v.asc ? ["Lagna"] : []), ...(["Moon", "Venus", "Jupiter", v.lordOf(7)] as SevenPlanet[]).filter((id, i, a) => a.indexOf(id) === i && d9(id) === v.at[id].sign)]
  if (vargottama.length) f.push({ id: "vargottama", tone: "good", text: `${list(vargottama)} ${vargottama.length > 1 ? "are" : "is"} vargottama (the same sign in both charts), which adds steadiness.`, source: null })
  const occupants = v.chart.planets.filter((p) => d9(p.id) === seventh).map((p) => p.id)
  return { lagna: SIGNS[lagna].name, seventhSign: SIGNS[seventh].name, seventhLord: d9Lord, seventhLordSign: SIGNS[d9(d9Lord)].name, occupants, vargottama, findings: f }
}

function readManglik(v: View): PersonReading["manglik"] {
  const m = v.chart.manglik
  const mars = v.at.Mars
  const { with: company, aspectedBy } = v.around("Mars")
  const easing = [...new Set([...company, ...aspectedBy])].filter((x) => v.benefic[x])
  const inBphs = [4, 7, 8, 12].includes(m.marsHouse)
  const present = m.fromLagna || m.fromMoon
  const f: Finding[] = []
  if (present) {
    if (inBphs && easing.length) f.push({ id: "mars-eased", tone: "good", text: `${list(easing)} ${easing.length > 1 ? "join or aspect" : company.includes(easing[0]) ? "joins" : "aspects"} Mars. The classical rule counts Mars only when no benefic does.`, source: BPHS("80.47") })
    if (inBphs && !easing.length) f.push({ id: "mars-bphs", tone: "hard", text: `Mars is in the ${ORD(m.marsHouse)} from the Lagna, with no benefic joining or aspecting it: the classical form of this dosha.`, source: BPHS("80.47") })
    if (!inBphs) f.push({ id: "mars-wider", tone: "note", text: m.fromLagna ? `Mars is in the ${ORD(m.marsHouse)} from the Lagna. Common practice counts it; the classical verse names only the 4th, 7th, 8th and 12th.` : "The dosha is counted from the Moon only. The classical verse counts from the Lagna.", source: BPHS("80.47") })
    if (STRONG.includes(mars.dignity)) f.push({ id: "mars-dignified", tone: "good", text: `Mars is ${mars.dignity === "exalted" ? "exalted" : "in its own sign"}. Many astrologers treat the dosha as reduced.`, source: null })
  }
  return {
    present,
    from: [m.fromLagna && "Lagna", m.fromMoon && "Moon", m.fromVenus && "Venus"].filter(Boolean) as PersonReading["manglik"]["from"],
    marsHouse: m.marsHouse,
    marsSign: mars.signName,
    bphs: inBphs && !easing.length,
    findings: f,
  }
}

function couplesManglik(b: PersonReading["manglik"], g: PersonReading["manglik"]): Finding[] {
  if (b.bphs && g.bphs) return [{ id: "both-bphs", tone: "good", text: "Both charts have the classical form of Mangal dosha. The text says that when two such people marry, it ceases to have effect.", source: BPHS("80.48–49") }]
  if (b.present && g.present) return [{ id: "both", tone: "note", text: "Both charts have Mangal dosha. Many traditions regard it as balanced between the partners; the classical verse says so only for its narrower form, which the two charts don't both have.", source: BPHS("80.48–49") }]
  if (!b.present && !g.present) return [{ id: "neither", tone: "good", text: "Neither chart has Mangal dosha from the Lagna or the Moon.", source: null }]
  const one = b.present ? b : g
  return [one.bphs ? { id: "one-bphs", tone: "hard", text: "Only one chart has Mangal dosha, and it is the classical form. Traditionally this calls for a closer look by an astrologer.", source: BPHS("80.47") } : { id: "one", tone: "note", text: "Only one chart has Mangal dosha, and not in its classical form. Traditions differ on how much weight to give it.", source: BPHS("80.47") }]
}

const relation = (a: SevenPlanet, b: SevenPlanet) => {
  if (a === b) return "same" as const
  const pair = [NATURAL_RELATIONS[a][b], NATURAL_RELATIONS[b][a]]
  return pair.includes("enemy") ? (pair.includes("friend") ? ("mixed" as const) : ("enemy" as const)) : pair.includes("friend") ? ("friend" as const) : ("neutral" as const)
}

/** Two signs compared both ways: 1/1, 1/7, 3/11, 4/10 and 5/9 sit well together; 2/12 and 6/8 don't. For Moons, 5/9 is left open, as Bhakoot counts it against. */
function signsTogether(id: string, what: string, a: number, b: number, moons = false): Finding {
  const d = houseFrom(a, b)
  const pair = d === 1 ? "the same sign" : d === 7 ? "opposite signs (1/7)" : `a ${[d, 14 - d].sort((x, y) => x - y).join("/")} relationship`
  const bad = [2, 12, 6, 8].includes(d)
  return { id, tone: bad ? "hard" : moons && [5, 9].includes(d) ? "note" : "good", text: `${what} are in ${pair} (${SIGNS[a].name} and ${SIGNS[b].name})${bad ? ", which asks for adjustment" : ""}.`, source: null }
}

/** How `from`'s planets fall on `to`'s Moon, Venus, Lagna and 7th house, by whole sign. */
function influences(from: View, to: View): Finding[] {
  const [a, b] = [from.chart.input.name, to.chart.input.name]
  const points: [string, number][] = [["Moon", to.at.Moon.sign], ["Venus", to.at.Venus.sign], ["7th house", (to.asc + 6) % 12]]
  const out: Finding[] = []
  for (const id of ["Jupiter", "Venus", "Mars", "Saturn", "Rahu", "Ketu"] as const) {
    const joins = points.filter(([, s]) => from.at[id].sign === s).map(([n]) => n)
    // Venus aspects only the 7th from itself; the nodes are read by position alone.
    const aspects = isNode(id) ? [] : points.filter(([, s]) => from.aspectsOn(s).includes(id)).map(([n]) => n)
    if (!joins.length && !aspects.length) continue
    const parts = [joins.length && `falls on ${b}'s ${list(joins)}`, aspects.length && `aspects ${b}'s ${list(aspects)}`].filter(Boolean)
    const good = id === "Jupiter" || id === "Venus"
    const meaning = { Jupiter: "support and goodwill", Venus: "affection and attraction", Mars: "passion, and friction to manage", Saturn: "commitment, and a sense of weight", Rahu: "intensity and restlessness", Ketu: "distance or detachment" }[id]
    out.push({ id: `${id}-influence`, tone: good ? "good" : "note", text: `${a}'s ${id} ${parts.join(" and ")}: ${meaning}.`, source: null })
  }
  return out
}

/** Phaladeepika 10.11: the bride's Moon sign is in trine to the sign or navamsha of the lords of the groom's 1st or 7th. */
function brideMoonRule(boy: View, girl: View): Finding | null {
  const moon = girl.at.Moon.sign
  const hits = [...new Set([boy.lordOf(1), boy.lordOf(7)])].filter((id) => [boy.at[id].sign, vargaSign(boy.at[id].longitude, 9)].some((s) => [1, 5, 9].includes(houseFrom(s, moon))))
  if (!hits.length) return null
  return { id: "bride-moon", tone: "note", text: `${girl.chart.input.name}'s Moon sign is in trine to the sign or navamsha of ${list(hits)} in ${boy.chart.input.name}'s chart, one of the classical signs of a wife's Moon. It is a broad rule that many pairs meet.`, source: PD("10.11") }
}

export function compatibility(boyChart: BirthChart, girlChart: BirthChart, match: MatchResult): Compatibility {
  const [b, g] = [view(boyChart), view(girlChart)]
  const person = (v: View): PersonReading => ({ seventh: readSeventh(v), venus: readVenus(v), jupiter: readJupiter(v), navamsha: readNavamsha(v), manglik: readManglik(v) })
  const [boy, girl] = [person(b), person(g)]

  const [bm, gm] = [b.at.Moon, g.at.Moon]
  const sameStar = bm.nakshatraIndex === gm.nakshatraIndex
  const sameSign = bm.sign === gm.sign
  const distance = houseFrom(bm.sign, gm.sign)
  const pair = match.doshas.bhakoot ? [distance, 14 - distance].sort((x, y) => x - y).join("/") : null
  const moonLords = relation(SIGNS[bm.sign].lord, SIGNS[gm.sign].lord)
  const mutualFriends = moonLords === "same" || (NATURAL_RELATIONS[SIGNS[bm.sign].lord][SIGNS[gm.sign].lord] === "friend" && NATURAL_RELATIONS[SIGNS[gm.sign].lord][SIGNS[bm.sign].lord] === "friend")

  const lords = relation(b.lordOf(7), g.lordOf(7))
  const lagnaLords = relation(b.lordOf(1), g.lordOf(1))
  const lordFinding = (id: string, what: string, r: typeof lords, x: SevenPlanet, y: SevenPlanet): Finding => ({
    id,
    tone: r === "same" || r === "friend" ? "good" : r === "enemy" ? "hard" : "note",
    text: r === "same" ? `Both ${what} have the same lord, ${x}.` : `The lords of the two ${what}, ${x} and ${y}, are ${{ friend: "friendly", neutral: "neutral to each other", mixed: "friendly one way and inimical the other", enemy: "inimical" }[r]}.`,
    source: null,
  })
  const bride = brideMoonRule(b, g)
  const d9 = (v: View, id: PlanetId) => vargaSign(v.at[id].longitude, 9)
  const d9Lagna = (v: View) => vargaSign(v.chart.ascendant.longitude, 9)

  return {
    boy,
    girl,
    manglik: couplesManglik(boy.manglik, girl.manglik),
    nadi: {
      present: match.doshas.nadi,
      exceptions: match.doshas.nadi
        ? [
            { text: "Same Moon sign, different nakshatras", applies: sameSign && !sameStar, source: null },
            { text: "Same nakshatra, different Moon signs", applies: sameStar && !sameSign, source: null },
            { text: "Same nakshatra, different padas", applies: sameStar && bm.pada !== gm.pada, source: null },
          ]
        : [],
    },
    bhakoot: {
      present: match.doshas.bhakoot,
      pair,
      exceptions: pair
        ? pair === "6/8"
          ? [{ text: "The text allows no exception for a 6/8 relationship", applies: false, source: "Narada Purana 56.34.503–504" }]
          : [{ text: "Moon-sign lords are the same or mutual friends", applies: mutualFriends, source: "Narada Purana 56.34.504" }]
        : [],
    },
    navamsha: [signsTogether("d9-lagnas", "The Navamsha Lagnas", d9Lagna(b), d9Lagna(g)), signsTogether("d9-moons", "The Moons in the Navamsha", d9(b, "Moon"), d9(g, "Moon"), true)],
    mutual: [
      signsTogether("lagnas", "The two Lagnas", b.asc, g.asc),
      lordFinding("lagna-lords", "Lagnas", lagnaLords, b.lordOf(1), g.lordOf(1)),
      lordFinding("seventh-lords", "7th houses", lords, b.lordOf(7), g.lordOf(7)),
      ...influences(b, g),
      ...influences(g, b),
      ...(bride ? [bride] : []),
    ],
  }
}
