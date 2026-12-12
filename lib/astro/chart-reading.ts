/**
 * Answers about one chosen chart (D1 or a divisional chart) and about life topics such as
 * education or career. Deterministic: no AI and no network. Every placement quoted is read from
 * the computed BirthChart, and each topic verdict is an open tally of the rules below.
 *
 * Topic rules, applied to the birth chart and to the topic's own divisional chart:
 *  - the lord of a topic house well placed (1, 2, 4, 5, 7, 9, 10, 11) counts for, in 6, 8 or 12 against;
 *  - that lord, or a planet signifying the topic, exalted or in its own sign counts for, debilitated against;
 *  - a natural benefic in a topic house counts for; a malefic counts against, except in 3, 6, 10, 11.
 *    Planets that rule a topic house are judged as its lord only, so nothing is counted twice.
 *
 * Client-safe: constants and stored chart data only.
 */
import { answerQuestion, type AssistantAnswer, type AssistantLink } from "./assistant"
import { EXALTATION, NATURAL_BENEFICS, PLANET_IDS, SIGNS, type PlanetId } from "./constants"
import type { BirthChart } from "./types"
import { VARGA_NAMES, type VargaDivision } from "./varga"

type Topic = { id: string; label: string; match: RegExp; houses: number[]; karakas: PlanetId[]; division: VargaDivision; question: string }

const TOPICS: Topic[] = [
  { id: "education", label: "education", match: /\b(educat\w*|study|studies|studying|learning|exams?|college|university|school|academics?)\b/, houses: [4, 5, 9], karakas: ["Jupiter", "Mercury"], division: 24, question: "Will higher education benefit me?" },
  { id: "wealth", label: "wealth", match: /\b(wealth\w*|money|financ\w*|income|rich|earn\w*|savings|invest\w*|prosper\w*)\b/, houses: [2, 11], karakas: ["Jupiter", "Venus"], division: 2, question: "Will I build wealth?" },
  { id: "marriage", label: "marriage", match: /\b(marri\w*|marry|spouse|wife|husband|partner|relationships?|love|wedding)\b/, houses: [7], karakas: ["Venus", "Jupiter"], division: 9, question: "How does my marriage look?" },
  { id: "career", label: "career", match: /\b(career|job|jobs|profession\w*|business|promotion|occupation|work)\b/, houses: [10], karakas: ["Sun", "Saturn", "Mercury"], division: 10, question: "How does my career look?" },
  { id: "children", label: "children", match: /\b(child|children|kids?|sons?|daughters?|progeny|baby)\b/, houses: [5], karakas: ["Jupiter"], division: 7, question: "What about children?" },
  { id: "property", label: "property", match: /\b(property|properties|real estate|land|home)\b/, houses: [4], karakas: ["Mars", "Moon"], division: 4, question: "Will I own property?" },
  { id: "siblings", label: "siblings and courage", match: /\b(siblings?|brothers?|sisters?|courage)\b/, houses: [3], karakas: ["Mars"], division: 3, question: "What about my siblings?" },
  { id: "parents", label: "parents", match: /\b(parents?|mother|father)\b/, houses: [4, 9], karakas: ["Moon", "Sun"], division: 12, question: "What about my parents?" },
  { id: "vehicles", label: "vehicles and comforts", match: /\b(vehicles?|cars?|comforts?|luxur\w*)\b/, houses: [4], karakas: ["Venus"], division: 16, question: "Will I own a vehicle?" },
  { id: "spirituality", label: "spiritual life", match: /\b(spiritual\w*|meditat\w*|moksha|religio\w*|devotion|worship)\b/, houses: [5, 9], karakas: ["Jupiter", "Ketu"], division: 20, question: "What about my spiritual path?" },
  { id: "health", label: "health", match: /\b(health\w*|illness|disease|fitness|sick)\b/, houses: [1], karakas: ["Sun", "Moon"], division: 30, question: "How is my health?" },
]

const WELL_PLACED = [1, 2, 4, 5, 7, 9, 10, 11]
const HARD = [6, 8, 12]
const MALEFIC_WELCOME = [3, 6, 10, 11]
const ORD = (n: number) => `${n}${n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th"}`
const list = (xs: (string | number)[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`)

/** "Hora (D2)" */
export const chartLabel = (division: number) => `${VARGA_NAMES[division as VargaDivision]?.name ?? "Divisional"} (D${division})`

type View = { division: number; asc: number; sign: Record<PlanetId, number> }

function viewOf(chart: BirthChart, division: number): View | null {
  if (division === 1) return { division, asc: chart.ascendant.sign, sign: Object.fromEntries(chart.planets.map((p) => [p.id, p.sign])) as Record<PlanetId, number> }
  const v = chart.vargas[`D${division}`]
  return v ? { division, asc: v.ascendantSign, sign: v.planets } : null
}

const houseOf = (v: View, id: PlanetId) => ((v.sign[id] - v.asc + 12) % 12) + 1
const signAt = (v: View, house: number) => (v.asc + house - 1) % 12
const inHouse = (v: View, house: number) => PLANET_IDS.filter((id) => houseOf(v, id) === house)

type SignStrength = "exalted" | "in its own sign" | "debilitated"
function strengthBySign(id: PlanetId, sign: number): SignStrength | null {
  if (SIGNS[sign].lord === id) return "in its own sign"
  if (EXALTATION[id].sign === sign) return "exalted"
  return (EXALTATION[id].sign + 6) % 12 === sign ? "debilitated" : null
}

type Factor = { good: boolean; text: string }

function factorsIn(v: View, topic: Topic): Factor[] {
  const out: Factor[] = []
  const where = v.division === 1 ? "birth chart" : `D${v.division}`
  const add = (good: boolean, text: string) => out.push({ good, text: `${text} (${where})` })
  const judged = new Set<PlanetId>()
  const lords = topic.houses.map((h) => SIGNS[signAt(v, h)].lord as PlanetId)
  const bySign = (id: PlanetId, role: string) => {
    if (judged.has(id)) return
    judged.add(id)
    const s = strengthBySign(id, v.sign[id])
    if (s) add(s !== "debilitated", `${id}, ${role}, is ${s}`)
  }
  for (const h of topic.houses) {
    const lord = SIGNS[signAt(v, h)].lord
    const at = houseOf(v, lord)
    if (WELL_PLACED.includes(at)) add(true, `${lord}, lord of the ${ORD(h)}, is well placed in the ${ORD(at)} house`)
    else if (HARD.includes(at)) add(false, `${lord}, lord of the ${ORD(h)}, falls in the difficult ${ORD(at)} house`)
    bySign(lord, `lord of the ${ORD(h)}`)
    for (const id of inHouse(v, h)) {
      if (lords.includes(id)) continue
      const s = strengthBySign(id, v.sign[id])
      if (NATURAL_BENEFICS.includes(id)) add(true, `${id}, a benefic, is in the ${ORD(h)} house`)
      else if (MALEFIC_WELCOME.includes(h)) add(true, `${id} does well in the ${ORD(h)} house`)
      else if (!s || s === "debilitated") add(false, `${id}, a malefic, is in the ${ORD(h)} house`)
    }
  }
  for (const id of topic.karakas) bySign(id, `a significator of ${topic.label}`)
  return out
}

function sentence(title: string, factors: Factor[], max: number): string[] {
  if (!factors.length) return []
  const more = factors.length - max
  return [`${title}: ${factors.slice(0, max).map((f) => f.text).join("; ")}${more > 0 ? `; and ${more} more` : ""}.`]
}

function horaLine(v: View): string {
  const sun = PLANET_IDS.filter((id) => v.sign[id] === 4)
  const moon = PLANET_IDS.filter((id) => v.sign[id] === 3)
  return `In your Hora (D2) chart, ${list(sun) || "no planet"} ${sun.length === 1 || !sun.length ? "is" : "are"} in the Sun's hora (wealth through your own effort) and ${list(moon) || "no planet"} ${moon.length === 1 || !moon.length ? "is" : "are"} in the Moon's hora (wealth that is held and preserved).`
}

function topicAnswer(chart: BirthChart, topic: Topic, focus: number | null, asksWhen: boolean): AssistantAnswer {
  const d1 = viewOf(chart, 1)!
  const own = viewOf(chart, topic.division)
  // The Parashari hora uses only two signs, so it is described rather than read house by house.
  const factors = [...factorsIn(d1, topic), ...(own && topic.division !== 2 ? factorsIn(own, topic) : [])]
  const good = factors.filter((f) => f.good)
  const bad = factors.filter((f) => !f.good)
  const share = factors.length ? good.length / factors.length : 0.5
  const verdict = share >= 0.6 ? `your chart supports ${topic.label}` : share <= 0.4 ? `your chart shows more strain than support for ${topic.label}` : `your chart is mixed for ${topic.label}`
  const sources = own ? `your birth chart and your ${chartLabel(topic.division)} chart` : "your birth chart"

  const lines = [`On balance, ${verdict}: ${good.length} ${good.length === 1 ? "factor" : "factors"} for, ${bad.length} against.`]
  if (focus && focus !== 1 && focus !== topic.division) {
    lines.push(`${topic.label[0].toUpperCase()}${topic.label.slice(1)} is traditionally read from D${topic.division}, not D${focus}, so I used ${sources}.`)
  } else {
    lines.push(`Read from ${sources}: the ${list(topic.houses.map(ORD))} ${topic.houses.length > 1 ? "houses" : "house"}, with ${list(topic.karakas)} as ${topic.karakas.length > 1 ? "significators" : "significator"}.`)
  }
  if (topic.division === 2 && own) lines.push(horaLine(own))
  lines.push(...sentence("In your favour", good, 4), ...sentence("Against", bad, 3))
  const links: AssistantLink[] = []
  if (focus !== topic.division) links.push({ label: `D${topic.division} chart`, href: `/charts/d${topic.division}` })
  if (topic.id === "marriage" || topic.id === "career") links.push({ label: "Life Prediction", href: "/advanced/life-prediction" })
  if (asksWhen) lines.push(links.some((l) => l.label === "Life Prediction") ? "This reading gives no dates; timing windows are in Life Prediction." : "This reading gives no dates.")
  return { lines, links }
}

function summary(chart: BirthChart, v: View): AssistantAnswer {
  const name = VARGA_NAMES[v.division as VargaDivision]
  const lord = SIGNS[v.asc].lord
  const pick = (want: SignStrength[]) => PLANET_IDS.filter((id) => want.includes(strengthBySign(id, v.sign[id])!))
  const strong = pick(["exalted", "in its own sign"])
  const weak = pick(["debilitated"])
  const same = v.division === 1 ? [] : chart.planets.filter((p) => p.sign === v.sign[p.id]).map((p) => p.id)
  const lines = [
    `This is your ${chartLabel(v.division)} chart${name ? `, read for ${name.signifies.toLowerCase()}` : ""}.`,
    `${SIGNS[v.asc].name} rises; its lord ${lord} is in the ${ORD(houseOf(v, lord))} house, in ${SIGNS[v.sign[lord]].name}.`,
  ]
  if (v.division === 2) lines.push(horaLine(v))
  lines.push(strong.length ? `Exalted or in their own sign: ${list(strong)}.` : "No planet is exalted or in its own sign.")
  if (weak.length) lines.push(`Debilitated: ${list(weak)}.`)
  if (same.length) lines.push(`In the same sign as in the birth chart: ${list(same)}.`)
  return { lines }
}

const PLANET_WORDS: [PlanetId, RegExp][] = [
  ["Sun", /\b(sun|surya)\b/],
  ["Moon", /\b(moon|chandra)\b/],
  ["Mars", /\b(mars|mangal)\b/],
  ["Mercury", /\b(mercury|budh|budha)\b/],
  ["Jupiter", /\b(jupiter|guru|brihaspati)\b/],
  ["Venus", /\b(venus|shukra)\b/],
  ["Saturn", /\b(saturn|shani)\b/],
  ["Rahu", /\brahu\b/],
  ["Ketu", /\bketu\b/],
]

/** Placement questions about a divisional chart; null when the question is about something else. */
function vargaAnswer(q: string, v: View): AssistantAnswer | null {
  const label = chartLabel(v.division)
  if (/\b(lagna|ascendant|rising)\b/.test(q) && !/special|hora lagna/.test(q)) {
    const lord = SIGNS[v.asc].lord
    return { lines: [`In your ${label} chart the Lagna is ${SIGNS[v.asc].name}. Its lord ${lord} is in ${SIGNS[v.sign[lord]].name}, the ${ORD(houseOf(v, lord))} house.`] }
  }
  const m = q.match(/\b(\d{1,2})(?:st|nd|rd|th)? (?:house|bhava|lord)\b/) ?? q.match(/\bhouse (\d{1,2})\b/)
  if (m) {
    const n = Number(m[1])
    if (n < 1 || n > 12) return { lines: ["Houses run from 1 to 12."] }
    const lord = SIGNS[signAt(v, n)].lord
    const here = inHouse(v, n)
    return {
      lines: [
        `In your ${label} chart the ${ORD(n)} house is ${SIGNS[signAt(v, n)].name}. Its lord ${lord} is in the ${ORD(houseOf(v, lord))} house.`,
        here.length ? `${here.length > 1 ? "Planets" : "Planet"} in it: ${list(here)}.` : "No planets occupy it.",
      ],
    }
  }
  const planets = PLANET_WORDS.filter(([, re]) => re.test(q)).map(([id]) => id)
  if (!planets.length) return null
  return {
    lines: planets.map((id) => {
      const s = strengthBySign(id, v.sign[id])
      return `In your ${label} chart ${id} is in ${SIGNS[v.sign[id]].name}, the ${ORD(houseOf(v, id))} house${s ? `, ${s}` : ""}.`
    }),
  }
}

/** Subjects the general assistant answers better than a topic reading. */
const GENERAL = /\b(yogas?|dasha|mahadasha|antardasha|manglik|mangal dosha|kuja dosha|sade sati|panchang|tithi|shadbala|strongest|weakest|nakshatra|ashtakavarga|arudha|rashi|rasi|(sun|moon) sign)\b/

/**
 * Answer a question, reading from `division` when the user has picked a chart.
 * Falls back to the general chart assistant for everything that isn't about that chart.
 */
export function answerAboutChart(question: string, chart: BirthChart | null, division: number | null = null, now: Date = new Date()): AssistantAnswer {
  const q = ` ${question.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ")} `
  const defines = /\b(what (is|are|does)|whats|define|meaning|mean)\b/.test(q) && !/\b(my|me|i|this)\b/.test(q)
  const view = chart && division ? viewOf(chart, division) : null
  if (chart && view && /\b(this|the) chart\b|^ (explain|describe|summary|summarise|summarize) $/.test(q) && !TOPICS.some((t) => t.match.test(q))) return summary(chart, view)
  if (chart && !defines && !GENERAL.test(q)) {
    const specific = view && view.division !== 1 ? vargaAnswer(q, view) : null
    if (specific) return specific
    const namesPlacement = PLANET_WORDS.some(([, re]) => re.test(q)) || /\b\d{1,2}(st|nd|rd|th)? (house|bhava|lord)\b|\bhouse \d/.test(q) || /\b(lagna|ascendant)\b/.test(q)
    const topic = namesPlacement ? undefined : TOPICS.find((t) => t.match.test(q))
    if (topic) return topicAnswer(chart, topic, division, /\bwhen\b/.test(q))
  }
  return answerQuestion(question, chart, now)
}

/** Questions to offer under a chart card. */
export function suggestionsFor(division: number): string[] {
  const own = TOPICS.find((t) => t.division === division)?.question
  return ["Explain this chart", own ?? "How does my career look?", division === 1 ? "Will higher education benefit me?" : "Where is Jupiter?"]
}
