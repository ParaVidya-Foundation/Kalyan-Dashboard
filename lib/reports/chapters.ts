import { BODY_NOTE, GEM_NOTE } from "./notes"
import { NAKSHATRAS, PLANET_ABBR, PLANET_IDS, SEVEN_PLANETS, SIGNS, type PlanetId, type SevenPlanet } from "@/lib/astro/constants"
import type { DashaPeriod } from "@/lib/astro/dasha"
import { activePeriods } from "@/lib/astro/dasha"
import { chartFacts, lordOf, occupants, signOfHouse, type ChartFacts } from "@/lib/astro/prediction/facts"
import type { CategoryPrediction, PredictionReport } from "@/lib/astro/prediction/engine"
import type { TransitReport, Varshaphala } from "@/lib/astro/predictive"
import type { BirthChart, PlanetPosition, Yoga } from "@/lib/astro/types"
import { VARGA_NAMES, type VargaDivision } from "@/lib/astro/varga"
import { isDifficult, leadingYogas } from "@/lib/astro/yoga-library"
import { fullAspect } from "@/lib/astro/yogas"
import { yogasOf } from "@/lib/astro/yogas-raman"
import type { Report as LoShu, Block as LoShuBlock } from "@/lib/numerology/report"
import type { MatchResponse } from "@/lib/services/matching-service"
import { HOUSES, PLANET_COLORS, listOf, ordinal } from "@/lib/viz/planets"
import { extremes, periodPlanet, savTone, shadbalaRanking } from "@/lib/viz/read"
import { isTurned, type ReportKind } from "./catalog"
import type { Block, Chapter, ChartFigure, Mark } from "./doc"
import { AILMENTS, BODY, IN_HOUSE, LORD_PERIOD, PERIOD, SIGN_NATURE, STONES, type Saying } from "./texts"

/** Everything a report may rest on. All of it comes from Kalyan's calculation engine. */
export type ReportData = {
  chart: BirthChart
  now: Date
  transits?: TransitReport
  predictions?: PredictionReport
  year?: Varshaphala
  numbers?: LoShu
  match?: MatchResponse
  partner?: BirthChart
}
export type Highlight = { title: string; text: string; mark: Mark }
export type Moment = { from: string; to?: string; what: string }
/** A chapter, what the summary page says about it, and its dates. */
export type Part = { chapter: Chapter; gist?: Highlight[]; dates?: Moment[] }

type Ctx = ReportData & { f: ChartFacts; by: Record<PlanetId, PlanetPosition>; day: (iso: string | Date) => string }
export function contextOf(data: ReportData): Ctx {
  const format = new Intl.DateTimeFormat("en-GB", { timeZone: data.chart.input.place.timezone, day: "numeric", month: "short", year: "numeric" })
  return { ...data, f: chartFacts(data.chart), by: Object.fromEntries(data.chart.planets.map((p) => [p.id, p])) as Ctx["by"], day: (d) => format.format(new Date(d)) }
}

// ---------------------------------------------------------------- Reading a chart

const PD = "Phaladeepika"
const DIGNITY: Record<PlanetPosition["dignity"], string> = { exalted: "exalted", moolatrikona: "in its moolatrikona sign", own: "in its own sign", friend: "in a friend's sign", neutral: "in a neutral sign", enemy: "in an enemy's sign", debilitated: "debilitated" }
const DIGNITY_WORD: Record<PlanetPosition["dignity"], string> = { exalted: "Exalted", moolatrikona: "Moolatrikona", own: "Own sign", friend: "Friend", neutral: "Neutral", enemy: "Enemy", debilitated: "Debilitated" }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const dms = (deg: number) => {
  const m = Math.floor((deg % 1) * 60)
  return `${Math.floor(deg)}° ${String(m).padStart(2, "0")}'`
}
const sign = (i: number) => SIGNS[((i % 12) + 12) % 12].name
const isNode = (id: PlanetId) => id === "Rahu" || id === "Ketu"
const housesOf = (c: Ctx, id: PlanetId) => (isNode(id) ? [] : Array.from({ length: 12 }, (_, i) => i + 1).filter((h) => lordOf(c.f, h) === id))
const covers = (h: number) => HOUSES[h - 1].governs

/** Badly placed: eclipsed, debilitated, in an enemy's sign, or in the 6th, 8th or 12th (Phaladeepika 2.36). */
function burdens(c: Ctx, id: PlanetId): string[] {
  const p = c.by[id]
  return [...(p.combust ? ["combust"] : []), ...(p.dignity === "debilitated" || p.dignity === "enemy" ? [DIGNITY[p.dignity]] : []), ...([6, 8, 12].includes(p.house) ? [`in the ${ordinal(p.house)} house`] : [])]
}
const aspecting = (c: Ctx, house: number) => PLANET_IDS.filter((id) => fullAspect(id, c.f.sign[id], signOfHouse(c.f, house)))

/** The rules of Phaladeepika 15.1-5, counted: what supports a house and what presses on it. */
export function judgeHouse(c: Ctx, house: number) {
  const lord = lordOf(c.f, house)
  const good: string[] = []
  const care: string[] = []
  for (const [list, verb] of [[occupants(c.f, house), "is in"], [aspecting(c, house), "aspects"]] as const)
    for (const id of list) (id === lord || c.f.benefic[id] ? good : care).push(`${id}${id === lord ? ", its lord," : c.f.benefic[id] ? " (benefic)" : " (malefic)"} ${verb} the house`)
  const bad = burdens(c, lord)
  if (bad.length) care.push(`its lord ${lord} is ${listOf(bad)}`)
  else good.push(`its lord ${lord} is well placed in the ${ordinal(c.f.house[lord])} house`)
  const mark: Mark = good.length > care.length ? "good" : care.length > good.length ? "care" : "neutral"
  return { lord, good, care, mark }
}
const VERDICT: Record<Mark, string> = { good: "More supports this house than presses on it", care: "More presses on this house than supports it", neutral: "Support and pressure are about equal here" }
function houseReading(c: Ctx, h: number, title?: string): Extract<Block, { type: "reading" }> {
  const j = judgeHouse(c, h)
  const inside = occupants(c.f, h)
  const said = inside.map((id) => ({ id, ...sayingFor(c, id) })).filter((x) => x.good || x.care)
  return {
    type: "reading", title: title ?? `${ordinal(h)} house: ${covers(h)}`, mark: j.mark,
    paras: [
      `${sign(c.f.ascSign + h - 1)} falls here, so ${j.lord} is its lord and stands in the ${ordinal(c.f.house[j.lord])} house (${covers(c.f.house[j.lord])}). ${VERDICT[j.mark]}.`,
      ...said.map((x) => `${x.id} here: ${sentence(x)}`),
    ],
    because: [...j.good.map((x) => `+ ${x}`), ...j.care.map((x) => `- ${x}`)].join("; ") || "No planet stands here or aspects the house",
    source: `${PD} 15.1-5${said.length ? `, ${listOf([...new Set(said.map((x) => x.verse))])}` : ""}`,
  }
}

/** The verse for a planet in its house. Two verses depend on more than the house, so only the half that applies is used. */
function sayingFor(c: Ctx, id: PlanetId): Saying {
  const p = c.by[id]
  const s = IN_HOUSE[id][p.house - 1]
  if (id === "Moon" && p.house === 1) return c.f.benefic.Moon ? { verse: s.verse, good: "a strong constitution, fearlessness, influence and wealth, because your Moon is waxing" } : { verse: s.verse, care: "a delicate constitution and worry, because your Moon is waning" }
  if (id === "Saturn" && p.house === 1) return ["own", "exalted", "moolatrikona"].includes(p.dignity) ? { verse: s.verse, good: "a rank like that of a ruler or the head of a town, because Saturn is strong by sign" } : { verse: s.verse, care: "hardship in early life, want and idleness" }
  return s
}
const sentence = (s: Pick<Saying, "good" | "care">) => [s.good && `tradition promises ${s.good}.`, s.care && `${s.good ? "It" : "tradition"} warns of ${s.care}.`].filter(Boolean).join(" ")

export const figure = (chart: BirthChart, division: number, title: string, note?: string): ChartFigure => {
  if (division === 1) return { title, note, ascendant: chart.ascendant.sign, signs: Object.fromEntries(chart.planets.map((p) => [p.id, p.sign])), retrograde: chart.planets.filter((p) => p.retrograde && !isNode(p.id)).map((p) => p.id) }
  const v = chart.vargas[`D${division}`]
  return { title, note, ascendant: v.ascendantSign, signs: v.planets }
}

// ---------------------------------------------------------------- Chapters from the birth chart

const clock = (iso: string | null | undefined, tz: string) => (iso ? new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)) : "Not available")

function birth(c: Ctx): Part {
  const { input, meta, panchang: p } = c.chart
  const tz = input.place.timezone
  const moon = c.by.Moon
  // The Panchang counts the stars from 1.
  const nak = NAKSHATRAS[p.nakshatra.index - 1]
  const offset = `${meta.utcOffsetMinutes < 0 ? "-" : "+"}${Math.floor(Math.abs(meta.utcOffsetMinutes) / 60)}:${String(Math.round(Math.abs(meta.utcOffsetMinutes) % 60)).padStart(2, "0")}`
  return {
    chapter: {
      id: "birth", title: "Birth details and main chart",
      blocks: [
        { type: "facts", rows: [["Name", input.name], ["Date of birth", c.day(`${input.date}T12:00:00Z`)], ["Time of birth", input.time], ["Place", input.place.name], ["Coordinates", `${input.place.latitude.toFixed(3)}, ${input.place.longitude.toFixed(3)}`], ["Time zone", `UTC ${offset}`], ["Ayanamsa", `${meta.ayanamsaName}, ${dms(meta.ayanamsaValue)}`], ["Lunar nodes", meta.nodeType === "true" ? "True node" : "Mean node"]] },
        { type: "charts", perRow: 2, charts: [figure(c.chart, 1, "Lagna chart (D1)"), figure(c.chart, 9, "Navamsa (D9)")] },
        { type: "heading", text: "Planets at birth" },
        {
          type: "table", widths: [1.25, 1.2, 0.9, 1.6, 0.6, 0.75, 1.3, 1.1], right: [2],
          head: ["Point", "Sign", "Degree", "Nakshatra", "Pada", "House", "Dignity", "State"],
          rows: [
            ["Lagna", c.chart.ascendant.signName, dms(c.chart.ascendant.degree), c.chart.ascendant.nakshatra, String(c.chart.ascendant.pada), "1", "", ""],
            ...c.chart.planets.map((x) => [x.id, x.signName, dms(x.degree), x.nakshatra, String(x.pada), String(x.house), DIGNITY_WORD[x.dignity], [x.retrograde && !isNode(x.id) && "Retrograde", x.combust && "Combust"].filter(Boolean).join(", ")]),
          ],
        },
        { type: "heading", text: "Panchang of the birth" },
        { type: "facts", rows: [["Weekday (Vara)", p.vara.name], ["Tithi", `${p.tithi.paksha} ${p.tithi.name}`], ["Nakshatra", `${p.nakshatra.name}, pada ${p.nakshatra.pada}`], ["Nakshatra lord", p.nakshatra.lord], ["Yoga", p.yoga.name], ["Karana", p.karana.name], ["Sunrise", clock(p.sunrise, tz)], ["Sunset", clock(p.sunset, tz)], ["Moon sign", moon.signName], ["Deity", nak.deity], ["Gana", nak.gana], ["Yoni", nak.yoni]] },
        ...(meta.warnings ?? []).map((w): Block => ({ type: "note", mark: "care", title: "About this birth time", text: w.message })),
      ],
    },
  }
}

function nature(c: Ctx): Part {
  const asc = c.chart.ascendant
  const lord = lordOf(c.f, 1)
  const l = c.by[lord]
  const bad = burdens(c, lord)
  const m = c.by.Moon
  const nak = NAKSHATRAS[m.nakshatraIndex]
  const text = `${asc.signName} rises, a ${SIGNS[asc.sign].modality} ${SIGNS[asc.sign].element} sign. It is ${SIGN_NATURE[asc.sign]}.`
  return {
    chapter: {
      id: "nature", title: "Your nature: Lagna and Moon", intro: "The Lagna is read for the body, character and direction of life. The Moon is read for the mind and feelings.",
      blocks: [
        { type: "reading", title: `${asc.signName} Lagna`, mark: "neutral", paras: [text], because: `The Lagna is at ${dms(asc.degree)} ${asc.signName}, in ${asc.nakshatra}`, source: "Sign, element and mode; wording by Kalyan" },
        {
          type: "reading", title: `Lagna lord ${lord} in the ${ordinal(l.house)} house`, mark: bad.length ? "care" : "good",
          paras: [`The lord of the Lagna is said to help the house where it stands, so ${covers(l.house)} become central themes for you.`, bad.length ? `It is ${listOf(bad)}. Tradition reads this as a call for more effort and care before the promise shows.` : `It is well placed and ${DIGNITY[l.dignity]}, which tradition counts as a strong support for the whole chart.`],
          because: `${lord} in ${l.signName}, ${DIGNITY[l.dignity]}`, source: `${PD} 15.9, 16.4`,
        },
        { type: "reading", title: `Moon in ${m.signName}`, mark: "neutral", paras: [`Your feelings move in a ${SIGNS[m.sign].element} sign: ${SIGN_NATURE[m.sign]}.`, `The birth star is ${m.nakshatra}, whose deity is ${nak.deity}. Its lord ${nak.lord} began your Vimshottari periods.`], because: `Moon at ${dms(m.degree)} ${m.signName}, ${ordinal(m.house)} house, ${c.f.benefic.Moon ? "waxing" : "waning"}`, source: "Sign, element and mode; wording by Kalyan" },
      ],
    },
    gist: [{ title: `${asc.signName} Lagna, Moon in ${m.signName}`, text: `${text} Its lord ${lord} stands in the ${ordinal(l.house)} house.`, mark: bad.length ? "neutral" : "good" }],
  }
}

function planets(c: Ctx): Part {
  const list = PLANET_IDS.map((id) => ({ id, p: c.by[id], s: sayingFor(c, id), bad: burdens(c, id) }))
  const best = list.filter((x) => !x.bad.length && ["exalted", "moolatrikona", "own"].includes(x.p.dignity))
  return {
    chapter: {
      id: "planets", title: "The nine planets in your houses", intro: "Each planet with what the Phaladeepika says of its house. The verse describes the house alone: sign, strength and aspects raise or lower it, so they are listed below each reading.",
      blocks: list.map(({ id, p, s, bad }): Block => {
        const rules = housesOf(c, id)
        const seen = PLANET_IDS.filter((x) => x !== id && fullAspect(x, c.f.sign[x], p.sign))
        const mates = PLANET_IDS.filter((x) => x !== id && c.f.sign[x] === p.sign)
        return {
          type: "reading", title: `${id} in the ${ordinal(p.house)} house`, mark: s.good && !s.care && !bad.length ? "good" : !s.good && bad.length ? "care" : "neutral",
          paras: [
            cap(sentence(s)),
            `${rules.length ? `For your Lagna, ${id} rules the ${listOf(rules.map(ordinal))} house${rules.length > 1 ? "s" : ""}. ` : ""}${bad.length ? `Here it is ${listOf(bad)}, ${s.good ? "so tradition expects less of the good side" : "so this place asks for more attention"}.` : `Here it is well placed, ${s.good ? "so the good side is said to show more fully" : "which is said to soften this"}.`}`,
          ],
          because: [`${p.signName} ${dms(p.degree)}, ${DIGNITY[p.dignity]}`, p.retrograde && !isNode(id) && "retrograde", p.combust && "combust", mates.length && `with ${listOf(mates)}`, seen.length && `aspected by ${listOf(seen)}`].filter(Boolean).join("; "),
          source: `${PD} ${s.verse}, 2.36, 15.18`,
        }
      }),
    },
    gist: best.length ? [{ title: "Strong by sign and place", text: `${listOf(best.map((x) => `${x.id} (${DIGNITY[x.p.dignity]}, ${ordinal(x.p.house)} house)`))}. Their periods and houses are where the chart gives most freely.`, mark: "good" }] : [],
  }
}

function houses(c: Ctx): Part {
  const marks = Array.from({ length: 12 }, (_, i) => ({ h: i + 1, ...judgeHouse(c, i + 1) }))
  const pick = (m: Mark) => marks.filter((x) => x.mark === m).map((x) => ordinal(x.h))
  return {
    chapter: {
      id: "houses", title: "The twelve houses", intro: "For each house: its sign and lord, who stands in it, who aspects it, and a simple count of supports against pressures. The count is Kalyan's own way of applying the verses. It is not a score from the text.",
      blocks: [
        { type: "table", head: ["House", "Area of life", "Sign", "Lord", "Lord in", "Planets", "Balance"], widths: [0.6, 2.7, 1.1, 0.95, 0.75, 1.4, 1], rows: marks.map((x) => [ordinal(x.h), cap(covers(x.h)), sign(c.f.ascSign + x.h - 1), x.lord, ordinal(c.f.house[x.lord]), occupants(c.f, x.h).map((id) => PLANET_ABBR[id]).join(" ") || "None", x.mark === "good" ? "Supported" : x.mark === "care" ? "Pressed" : "Mixed"]) },
        ...marks.map((x) => houseReading(c, x.h)),
      ],
    },
    gist: [
      ...(pick("good").length ? [{ title: "Best supported houses", text: `The ${listOf(pick("good"))}: ${marks.filter((x) => x.mark === "good").slice(0, 3).map((x) => covers(x.h).split(",")[0]).join("; ")}.`, mark: "good" as const }] : []),
      ...(pick("care").length ? [{ title: "Houses that ask for care", text: `The ${listOf(pick("care"))}: ${marks.filter((x) => x.mark === "care").slice(0, 3).map((x) => covers(x.h).split(",")[0]).join("; ")}.`, mark: "care" as const }] : []),
    ],
  }
}

const aspects = (c: Ctx): Part => ({
  chapter: {
    id: "aspects", title: "Aspects between the planets", intro: "Full aspects only: every planet looks at the 7th sign from itself; Mars also at the 4th and 8th, Jupiter at the 5th and 9th, Saturn at the 3rd and 10th.",
    blocks: [{
      type: "table", head: ["Planet", "Stands in", "Aspects houses", "Aspects planets", "Together with"], widths: [0.9, 1, 1.3, 2, 1.8],
      rows: PLANET_IDS.map((id) => {
        const on = Array.from({ length: 12 }, (_, i) => i + 1).filter((h) => fullAspect(id, c.f.sign[id], signOfHouse(c.f, h)))
        return [id, ordinal(c.f.house[id]), on.map(ordinal).join(", ") || "None", PLANET_IDS.filter((x) => x !== id && fullAspect(id, c.f.sign[id], c.f.sign[x])).join(", ") || "None", PLANET_IDS.filter((x) => x !== id && c.f.sign[x] === c.f.sign[id]).join(", ") || "Alone"]
      }),
    }, { type: "text", soft: true, text: `Source: ${PD} 2.23. Rahu and Ketu are given no aspect here, because texts disagree.` }],
  },
})

function vargas(c: Ctx): Part {
  const all = Object.keys(c.chart.vargas).map((k) => Number(k.slice(1)) as VargaDivision).filter((d) => d > 1).sort((a, b) => a - b)
  const top = PLANET_IDS.filter((id) => c.f.navamsa[id] === c.f.sign[id])
  return {
    chapter: {
      id: "vargas", title: "Divisional charts", intro: "Each sign is divided further, and every division is read for one area of life. The higher divisions change within minutes, so they are only as good as the birth time.",
      blocks: [
        ...(top.length ? [{ type: "reading", title: "Vargottama planets", mark: "good", paras: [`${listOf(top)} ${top.length > 1 ? "stand" : "stands"} in the same sign in the birth chart and the Navamsa. Tradition counts this as added strength.`], source: "Common tradition; no text checked" } as Block] : []),
        { type: "charts", perRow: 3, charts: all.map((d) => figure(c.chart, d, `${VARGA_NAMES[d].name} (D${d})`, VARGA_NAMES[d].signifies)) },
      ],
    },
  }
}

function strengths(c: Ctx): Part {
  const ranked = shadbalaRanking(c.chart)
  const st = c.chart.strength
  if (!ranked || !st) return { chapter: { id: "strengths", title: "Planet strength", blocks: [{ type: "note", text: "Shadbala needs a sunrise and a sunset on the day of birth. There was none at this latitude, so it is left out." }] } }
  const n = (x: number) => x.toFixed(0)
  const weak = ranked.filter((r) => r.ratio < 1)
  return {
    chapter: {
      id: "strengths", title: "Planet strength (Shadbala)", intro: "Six kinds of strength added together. The dashed line marks the minimum that Brihat Parashara Hora Shastra asks of each planet.",
      blocks: [
        { type: "bars", max: Math.max(1.2, ...ranked.map((r) => r.ratio)) * 1.05, mark: 1, bars: ranked.map((r) => ({ label: r.id, value: r.ratio, show: `${Math.round(r.ratio * 100)}%`, color: PLANET_COLORS[r.id], tone: r.ratio >= 1 ? "good" : "care" })) },
        { type: "heading", text: "The six strengths, in virupas" },
        { type: "table", head: ["Planet", "Position", "Direction", "Time", "Motion", "Natural", "Aspect", "Total", "Needed"], widths: [1.1, 1, 1, 1, 1, 1, 1, 1, 1], right: [1, 2, 3, 4, 5, 6, 7, 8], strong: [7], rows: SEVEN_PLANETS.map((id) => { const s = st.shadbala.planets[id]; return [id, n(s.sthana.total), n(s.dig), n(s.kala.total), n(s.cheshta), n(s.naisargika), n(s.drik), n(s.total), n(s.required * 60)] }) },
        { type: "heading", text: "House strength (Bhava Bala), in rupas" },
        { type: "columns", max: Math.max(...st.bhavaBala.map((b) => b.rupas)), bars: st.bhavaBala.map((b) => ({ label: String(b.bhava), value: b.rupas, show: b.rupas.toFixed(1) })) },
      ],
    },
    gist: [{ title: `Strongest planet: ${ranked[0].id}`, text: `${ranked[0].id} has ${Math.round(ranked[0].ratio * 100)}% of the strength it needs.${weak.length ? ` ${listOf(weak.map((w) => w.id))} ${weak.length > 1 ? "are" : "is"} below the minimum.` : " No planet is below its minimum."}`, mark: "good" }],
  }
}

function bindus(c: Ctx): Part {
  const { sav, bav } = c.chart.ashtakavarga
  const order = Array.from({ length: 12 }, (_, i) => (c.f.ascSign + i) % 12)
  const x = extremes(order.map((s) => sav[s]))
  const h = (l: number[]) => listOf(l.map((i) => ordinal(i + 1)))
  return {
    chapter: {
      id: "bindus", title: "House support (Ashtakavarga)", intro: "Each sign collects points from seven planets and the Lagna. 28 or more is counted as strong here, fewer than 25 as weak.",
      blocks: [
        { type: "columns", max: Math.max(40, x.max), bars: order.map((s, i) => ({ label: String(i + 1), value: sav[s], show: String(sav[s]), tone: { good: "good", mid: "neutral", weak: "care" }[savTone(sav[s])] as Mark })) },
        { type: "reading", title: "Most and least support", mark: "neutral", paras: [`The ${h(x.maxAt)} house${x.maxAt.length > 1 ? "s have" : " has"} the most points (${x.max}): ${x.maxAt.map((i) => covers(i + 1)).join("; ")}. Transits through this part of the chart are said to give more.`, `The ${h(x.minAt)} house${x.minAt.length > 1 ? "s have" : " has"} the fewest (${x.min}): ${x.minAt.map((i) => covers(i + 1)).join("; ")}. Plan ahead there.`], because: "Sarvashtakavarga of your chart" },
        { type: "heading", text: "Points by planet and house" },
        { type: "table", head: ["Planet", ...order.map((_, i) => String(i + 1)), "Total"], widths: [1.7, ...order.map(() => 0.75), 1], right: [...order.map((_, i) => i + 1), 13], strong: [13], rows: [...SEVEN_PLANETS.map((id) => [id, ...order.map((s) => String(bav[id][s])), String(bav[id].reduce((a, b) => a + b, 0))]), ["All", ...order.map((s) => String(sav[s])), String(sav.reduce((a, b) => a + b, 0))]] },
      ],
    },
  }
}

const yogaReading = (y: Yoga): Block => ({
  type: "reading", title: y.name, mark: y.category === "dosha" ? "care" : isDifficult(y) ? "neutral" : "good",
  paras: [y.description, ...(y.rule ? [`Rule used: ${y.rule}.`] : [])],
  because: y.evidence?.join("; "), source: y.source ?? "Common practice; no text checked",
})
function manglik(c: Ctx): Block {
  const m = c.chart.manglik
  const from = [m.fromLagna && "the Lagna", m.fromMoon && "the Moon", m.fromVenus && "Venus"].filter(Boolean) as string[]
  return {
    type: "reading", title: "Manglik check", mark: from.length ? "care" : "good",
    paras: [from.length ? `Mars stands in one of the counted houses from ${listOf(from)}, so the chart is called Manglik from there. This is common, and many exceptions are taught. It is a point to look at when two charts are compared, not a judgement on a person or a marriage.` : "Mars stands in none of the counted houses from the Lagna, the Moon or Venus, so the chart isn't Manglik."],
    because: `Mars is in the ${ordinal(m.marsHouse)} house from the Lagna. Counted houses: 1, 2, 4, 7, 8 and 12`, source: "Common practice; schools count differently",
  }
}
function yogas(c: Ctx, all: boolean): Part {
  const checked = yogasOf(c.chart)
  const here = checked.filter((y) => y.present)
  const good = leadingYogas(checked)
  const bad = here.filter((y) => y.category === "dosha")
  const off = checked.filter((y) => !y.present && y.cancellation)
  return {
    chapter: {
      id: "yogas", title: "Yogas and doshas", intro: "Named combinations found by Kalyan's rules. A yoga is said to show its result mainly in the periods of the planets that form it.",
      blocks: [
        { type: "heading", text: "Yogas found" }, ...(good.length ? good.map(yogaReading) : [{ type: "text", text: "None of the yogas that Kalyan checks is formed in this chart. That is ordinary, and it says nothing bad." } as Block]),
        { type: "heading", text: "Doshas" }, ...bad.map(yogaReading), manglik(c),
        ...(off.length ? [{ type: "heading", text: "Formed, but cancelled" } as Block, ...off.map((y): Block => ({ type: "reading", title: y.name, mark: "neutral", paras: [`Its basic condition holds, and a stated exception cancels it: ${y.cancellation}.`], because: y.evidence?.join("; "), source: y.source ?? "Common practice; no text checked" }))] : []),
        ...(all ? [{ type: "heading", text: "Everything that was checked" } as Block, { type: "table", head: ["Combination", "Kind", "In your chart", "Source"], widths: [2.2, 1.2, 1, 1.8], rows: checked.map((y) => [y.name, cap(y.category), y.present ? "Yes" : "No", y.source ?? "Common practice"]) } as Block] : []),
      ],
    },
    gist: [{ title: good.length ? `${good.length} ${good.length === 1 ? "yoga" : "yogas"} found` : "No special yoga found", text: good.length ? `${listOf(good.slice(0, 5).map((y) => y.name))}${good.length > 5 ? " and more" : ""}.` : "The chart is read from its houses and periods alone.", mark: good.length ? "good" : "neutral" }, ...(bad.length ? [{ title: "Doshas to know about", text: `${listOf(bad.map((y) => y.name))}. Read what each one means before giving it weight.`, mark: "care" as const }] : [])],
  }
}

// ---------------------------------------------------------------- Areas of life

const periodName = (md: string, ad?: string) => (ad ? `${md} / ${ad}` : md)
/** Antardashas in the next years whose lord rules or stands in one of these houses. */
function periodsFor(c: Ctx, wanted: number[], years = 12) {
  const until = c.now.getTime() + years * 365.25 * 864e5
  return c.chart.dashas.vimshottari.periods.flatMap((md) => (md.sub ?? []).map((ad) => ({ md: md.lord as PlanetId, ad: ad.lord as PlanetId, start: ad.start, end: ad.end })))
    .filter((p) => Date.parse(p.end) > c.now.getTime() && Date.parse(p.start) < until)
    .map((p) => ({ ...p, why: wanted.flatMap((h) => [...(lordOf(c.f, h) === p.ad ? [`lord of the ${ordinal(h)}`] : []), ...(c.f.house[p.ad] === h ? [`stands in the ${ordinal(h)}`] : [])]) }))
    .filter((p) => p.why.length)
}
function periodTable(c: Ctx, wanted: number[]): Block {
  const list = periodsFor(c, wanted)
  return list.length
    ? { type: "table", head: ["Period", "From", "To", "Why it counts", "The planet is"], widths: [1.7, 1.1, 1.1, 2, 1.7], rows: list.map((p) => [periodName(p.md, p.ad), c.day(p.start), c.day(p.end), cap(p.why.join(", ")), cap(burdens(c, p.ad).join(", ") || "Well placed")]) }
    : { type: "text", text: "No sub-period of the coming twelve years belongs to a planet that rules or stands in these houses." }
}

function outcome(p: CategoryPrediction): Block[] {
  const hold = p.natal.rules.filter((r) => r.holds)
  return hold.length
    ? hold.map((r): Block => ({ type: "reading", title: r.effect === "supportive" ? "Support in the birth chart" : "A point that asks for care", mark: r.effect === "supportive" ? "good" : "care", paras: [`${r.text}.`], because: r.evidence.join("; "), source: r.source ?? "Common practice; no text checked" }))
    : [{ type: "text", text: "None of the birth-chart rules that Kalyan checks for this area applies, for or against." }]
}
const POINTS_NOTE = "Points add up the traditional rules that hold in a period. They are not chances, and a high number promises nothing."
function windows(c: Ctx, p: CategoryPrediction): Block[] {
  const list = [...p.windows].slice(0, 8).sort((a, b) => a.start.localeCompare(b.start))
  return list.length
    ? [{ type: "table", head: ["Period", "Best stretch from", "To", "Points"], widths: [2, 1.6, 1.6, 0.8], right: [3], rows: list.map((w) => [periodName(w.mahadasha, w.antardasha), c.day(w.start), c.day(w.end), String(w.score)]) }, { type: "text", soft: true, text: POINTS_NOTE }]
    : [{ type: "text", text: "No supportive stretch was found in the coming years by these rules." }]
}
const moments = (c: Ctx, p: CategoryPrediction | undefined, what: string): Moment[] => (p?.windows ?? []).slice(0, 3).map((w) => ({ from: w.start, to: w.end, what: `${what}: ${periodName(w.mahadasha, w.antardasha)}` }))

function career(c: Ctx): Part {
  const p = c.predictions?.categories.find((x) => x.category === "career")
  const j = judgeHouse(c, 10)
  const fields = [...new Set((p?.profession ?? []).map((x) => x.indication).filter(Boolean))]
  return {
    chapter: {
      id: "career", title: "Career and work", intro: "Read from the 10th house, its lord, the Dashamsa and the periods that touch them.",
      blocks: [
        { type: "charts", perRow: 2, charts: [figure(c.chart, 1, "Lagna chart (D1)"), figure(c.chart, 10, "Dashamsa (D10)", "Career and status")] },
        houseReading(c, 10, "The 10th house: work and standing"),
        houseReading(c, 6, "The 6th house: daily work and service"),
        ...(p?.profession?.length ? [{ type: "heading", text: "Fields of work" } as Block, ...p.profession.map((x): Block => ({ type: "reading", title: `Counted from the ${x.from}`, mark: "neutral", paras: [`${x.indication || "The text names no field for this planet"}.`, "The list is old. Read it for the kind of work, and compare it with your own training and wishes."], because: `The 10th lord from the ${x.from} is ${x.tenthLord}. The lord of its Navamsa sign is ${x.navamsaLord}`, source: `${PD} 5.2-5.8` }))] : []),
        ...(p ? [{ type: "heading", text: "What the birth chart supports" } as Block, ...outcome(p), { type: "heading", text: "Periods that support work" } as Block, ...windows(c, p)] : []),
        ...(p?.changes.length ? [{ type: "heading", text: "Periods tied to change of position" } as Block, { type: "table", head: ["Period", "From", "To"], widths: [2, 1.6, 1.6], rows: p.changes.slice(0, 8).map((w) => [periodName(w.mahadasha, w.antardasha), c.day(w.start), c.day(w.end)]) } as Block, { type: "text", soft: true, text: `Source: ${PD} 20.14, 20.28. A change can be a loss or a move that you choose yourself.` } as Block] : []),
      ],
    },
    gist: [{ title: "Career", text: `${VERDICT[j.mark]}. The 10th lord ${j.lord} stands in the ${ordinal(c.f.house[j.lord])}.${fields.length ? ` Fields named: ${fields[0].toLowerCase()}.` : ""}`, mark: j.mark }],
    dates: moments(c, p, "Support for work"),
  }
}

function marriage(c: Ctx): Part {
  const p = c.predictions?.categories.find((x) => x.category === "marriage")
  const j = judgeHouse(c, 7)
  const v = c.by.Venus
  const bad = burdens(c, "Venus")
  const s = sayingFor(c, "Venus")
  return {
    chapter: {
      id: "marriage", title: "Marriage and partnership", intro: "Read from the 7th house, Venus, the Navamsa and the periods that touch them.",
      blocks: [
        { type: "charts", perRow: 2, charts: [figure(c.chart, 1, "Lagna chart (D1)"), figure(c.chart, 9, "Navamsa (D9)", "Marriage and dharma")] },
        houseReading(c, 7, "The 7th house: partner and marriage"),
        { type: "reading", title: `Venus, the planet of marriage, in the ${ordinal(v.house)} house`, mark: bad.length ? "care" : "good", paras: [cap(sentence(s)), bad.length ? `Venus is ${listOf(bad)}, which tradition reads as a reason to give relationships time and attention.` : "Venus is well placed, which tradition counts as support for affection and comfort."], because: `Venus in ${v.signName}, ${DIGNITY[v.dignity]}; in the Navamsa in ${sign(c.f.navamsa.Venus)}`, source: `${PD} ${s.verse}, 15.16` },
        manglik(c),
        ...(p ? [{ type: "heading", text: "What the birth chart supports" } as Block, ...outcome(p), { type: "heading", text: "Periods tied to marriage" } as Block, ...windows(c, p)] : []),
        { type: "note", text: "This chapter describes tendencies. Whether, when and whom to marry is for the two people to decide." },
      ],
    },
    gist: [{ title: "Marriage", text: `${VERDICT[j.mark]}. The 7th lord ${j.lord} stands in the ${ordinal(c.f.house[j.lord])}, and Venus is ${bad.length ? listOf(bad) : "well placed"}.`, mark: j.mark }],
    dates: moments(c, p, "Tied to marriage"),
  }
}

function wealth(c: Ctx): Part {
  const { sav } = c.chart.ashtakavarga
  const pts = (h: number) => sav[signOfHouse(c.f, h)]
  const l2 = lordOf(c.f, 2)
  const l11 = lordOf(c.f, 11)
  const l1 = lordOf(c.f, 1)
  const j2 = judgeHouse(c, 2)
  const j11 = judgeHouse(c, 11)
  const yoga = leadingYogas(yogasOf(c.chart)).filter((y) => (y.category === "dhana" || y.category === "raja" || y.category === "mahapurusha"))
  const inside2 = occupants(c.f, 2)
  const link = c.f.house[l2] === 1 && inside2.some((id) => c.f.benefic[id])
  const gains = [...new Set([c.f.house[l11], ...PLANET_IDS.filter((id) => id !== l11 && c.f.sign[id] === c.f.sign[l11]).flatMap((id) => housesOf(c, id))])].sort((a, b) => a - b)
  const ju = burdens(c, "Jupiter")
  const next = periodsFor(c, [2, 11])
  const best = next.filter((p) => !burdens(c, p.ad).length)
  return {
    chapter: {
      id: "wealth", title: "Wealth and money", intro: "The 2nd house is read for savings, the 11th for income, the 12th for spending, and Jupiter for wealth as a whole.",
      blocks: [
        { type: "charts", perRow: 2, charts: [figure(c.chart, 1, "Lagna chart (D1)"), figure(c.chart, 2, "Hora (D2)", "Wealth")] },
        houseReading(c, 2, "The 2nd house: savings and family wealth"),
        houseReading(c, 11, "The 11th house: income and gains"),
        houseReading(c, 12, "The 12th house: spending"),
        { type: "heading", text: "Where gains are said to come from" },
        { type: "reading", title: `The 11th lord ${l11} points to the ${listOf(gains.map(ordinal))} house${gains.length > 1 ? "s" : ""}`, mark: "neutral", paras: [`The verse looks for gains in the affairs of the house where the 11th lord stands, and of the houses ruled by planets joined with it: ${gains.map((h) => covers(h)).join("; ")}.`], because: `${l11} in the ${ordinal(c.f.house[l11])} house`, source: `${PD} 16.29` },
        ...(link ? [{ type: "reading", title: "The 2nd lord in the Lagna, with a benefic in the 2nd", mark: "good", paras: ["The verse promises riches, a prosperous family, good qualities and foresight."], because: `${l2} in the 1st house; ${listOf(inside2)} in the 2nd`, source: `${PD} 16.5` } as Block] : []),
        { type: "reading", title: "Jupiter, the planet of wealth", mark: ju.length ? "care" : "good", paras: [ju.length ? `Jupiter is ${listOf(ju)}. Tradition advises patience and good counsel in money matters.` : "Jupiter is well placed. Tradition counts this as support for steady growth."], because: `Jupiter in ${c.by.Jupiter.signName}, ${ordinal(c.by.Jupiter.house)} house, ${DIGNITY[c.by.Jupiter.dignity]}`, source: `${PD} 15.16, 2.36` },
        { type: "heading", text: "Support in Ashtakavarga points" },
        { type: "bars", max: 45, mark: 28, bars: [[1, "Self"], [2, "Savings"], [9, "Fortune"], [10, "Work"], [11, "Income"], [12, "Spending"]].map(([h, n]) => ({ label: `${ordinal(h as number)} ${n}`, value: pts(h as number), show: String(pts(h as number)), tone: { good: "good", mid: "neutral", weak: "care" }[savTone(pts(h as number))] as Mark })) },
        { type: "text", soft: true, text: pts(11) > pts(12) ? `The dashed line marks 28 points, counted as strong. Income (11th) has more points than spending (12th): ${pts(11)} against ${pts(12)}. By common practice this is a good sign for keeping money.` : `The dashed line marks 28 points, counted as strong. Spending (12th) has ${pts(11) === pts(12) ? "as many" : "more"} points ${pts(11) === pts(12) ? "as" : "than"} income (11th): ${pts(12)} against ${pts(11)}. By common practice a budget helps here.` },
        { type: "heading", text: "Yogas that touch wealth" }, ...(yoga.length ? yoga.map(yogaReading) : [{ type: "text", text: "None of the wealth, royal or great-person yogas that Kalyan checks is formed. Most charts earn without them." } as Block]),
        { type: "heading", text: "Periods tied to money, next twelve years" }, periodTable(c, [2, 11]),
        { type: "text", soft: true, text: `Source: ${PD} 20.3, 20.12. Periods of the lords of the 2nd and 11th are said to bring money when the planet is well placed.` },
        { type: "note", mark: "care", text: "This is traditional astrology and not financial advice. Please don't invest, borrow or leave work because of it." },
      ],
    },
    gist: [{ title: "Wealth", text: `Savings (2nd): ${VERDICT[j2.mark].toLowerCase()}. Income (11th): ${VERDICT[j11.mark].toLowerCase()}. The lords are ${l2 === l11 ? l2 : `${l2} and ${l11}`}${l1 === l2 || l1 === l11 ? ", and one of them also rules your Lagna" : ""}.`, mark: j11.mark === "good" || j2.mark === "good" ? "good" : j11.mark }],
    dates: best.slice(0, 3).map((p) => ({ from: p.start, to: p.end, what: `Money period: ${periodName(p.md, p.ad)}` })),
  }
}

function health(c: Ctx): Part {
  const l1 = lordOf(c.f, 1)
  const l6 = lordOf(c.f, 6)
  const r = c.f.rupas
  const stronger = l1 !== l6 && r[l1] !== undefined && r[l6] !== undefined ? r[l1]! > r[l6]! : null
  const bad = burdens(c, l1)
  const j = judgeHouse(c, 1)
  // Phaladeepika 14.1: planets in the 6th, 8th and 12th, the 6th lord, and planets joined with it.
  const why = new Map<PlanetId, string[]>()
  const add = (id: PlanetId, w: string) => why.set(id, [...(why.get(id) ?? []), w])
  for (const h of [6, 8, 12]) for (const id of occupants(c.f, h)) add(id, `stands in the ${ordinal(h)}`)
  add(l6, "rules the 6th")
  for (const id of PLANET_IDS) if (id !== l6 && c.f.sign[id] === c.f.sign[l6]) add(id, `is joined with the 6th lord ${l6}`)
  const list = [...why].sort((a, b) => b[1].length - a[1].length)
  const pressed = Array.from({ length: 12 }, (_, i) => i + 1).filter((h) => occupants(c.f, h).some((id) => !c.f.benefic[id]) && judgeHouse(c, h).mark === "care")
  return {
    chapter: {
      id: "health", title: "Health and vitality", intro: "Traditional ideas about the constitution, and the parts of the body tied to houses and planets.",
      blocks: [
        { type: "note", mark: "care", title: "Not medical advice", text: BODY_NOTE },
        { type: "heading", text: "Constitution" },
        houseReading(c, 1, "The 1st house: body and vitality"),
        { type: "reading", title: `The Lagna lord ${l1}`, mark: bad.length ? "care" : "good", paras: [bad.length ? `It is ${listOf(bad)}. Tradition advises rest, regular habits and early attention to small complaints.` : "It is well placed. Tradition connects this with strength, recovery and a cheerful outlook.", ...(stronger === null ? [] : [stronger ? `It has more Shadbala than ${l6}, the lord of the 6th house of illness. This is one of the signs the text gives for a sound constitution.` : `${l6}, the lord of the 6th house of illness, has more Shadbala than it. The text's sign for a sound constitution is therefore missing.`])], because: `${l1} in ${c.by[l1].signName}, ${ordinal(c.by[l1].house)} house${stronger === null ? "" : `; ${r[l1]!.toFixed(2)} rupas against ${r[l6]!.toFixed(2)}`}`, source: `${PD} 16.2, 16.4, 16.17` },
        { type: "heading", text: "Planets read for ailments" },
        { type: "text", text: "The text looks at planets in the 6th, 8th and 12th, the lord of the 6th, and planets joined with it. A planet named for several reasons is given more weight. These are old categories and not a diagnosis." },
        { type: "table", head: ["Planet", "Why", "Areas named by tradition", "Verse"], widths: [0.9, 2.1, 3.1, 0.7], rows: list.map(([id, w]) => [id, cap(w.join("; ")), cap(AILMENTS[id].areas), AILMENTS[id].verse]) },
        { type: "heading", text: "The body and the twelve houses" },
        { type: "table", head: ["House", "Part of the body", "Sign", "Planets there"], widths: [0.8, 1.6, 1.4, 3], rows: BODY.map((b, i) => [ordinal(i + 1), cap(b), sign(c.f.ascSign + i), occupants(c.f, i + 1).join(", ") || "None"]) },
        { type: "text", soft: true, text: `Source: ${PD} 1.4.${pressed.length ? ` Houses that hold a malefic and are pressed on balance: ${listOf(pressed.map((h) => `${ordinal(h)} (${BODY[h - 1]})`))}.` : " No house that holds a malefic is pressed on balance."}` },
        { type: "heading", text: "Everyday care" },
        { type: "bullets", items: ["See a doctor for any complaint, and keep up regular check-ups.", "Sleep, food and movement at steady hours: this is what the texts mean by a strong Lagna in daily life.", "Never stop or change a treatment because of a chart, a period or a stone."] },
      ],
    },
    gist: [{ title: "Health", text: `${bad.length ? `The Lagna lord ${l1} is ${listOf(bad)}, so steady habits matter` : `The Lagna lord ${l1} is well placed, a traditional sign of vitality`}. This is not medical advice.`, mark: bad.length ? "neutral" : j.mark === "care" ? "neutral" : "good" }],
  }
}

function gems(c: Ctx): Part {
  const roles = [[1, "Life stone", "for the self, health and confidence"], [5, "Merit stone", "for learning, children and good judgement"], [9, "Fortune stone", "for fortune, guidance and dharma"]] as const
  const picks = roles.map(([h, name, what]) => {
    const id = lordOf(c.f, h) as SevenPlanet
    const others = housesOf(c, id).filter((x) => [6, 8, 12].includes(x))
    return { h, name, what, id, others, bad: burdens(c, id) }
  })
  const good = new Set<PlanetId>(picks.map((p) => p.id))
  const avoid = SEVEN_PLANETS.filter((id) => !good.has(id) && housesOf(c, id).some((h) => [6, 8, 12].includes(h)))
  return {
    chapter: {
      id: "gems", title: "Gemstones", intro: "The Phaladeepika names a stone for each planet. Choosing them by the lords of the 1st, 5th and 9th houses is later practice, and is marked as such.",
      blocks: [
        ...picks.map((p): Block => {
          const s = STONES[p.id]
          return {
            type: "reading", title: `${p.name}: ${s.stone} (${s.sanskrit})`, mark: p.others.length ? "neutral" : "good",
            paras: [
              `${p.id} rules your ${ordinal(p.h)} house, so its stone is chosen ${p.what}. A less costly substitute in common use is ${s.substitute}.`,
              ...(p.others.length ? [`${p.id} also rules the ${listOf(p.others.map(ordinal))} house, which tradition treats with caution. Many astrologers would suggest a trial, or a mantra in place of the stone.`] : []),
            ],
            because: `${p.id} is in the ${ordinal(c.by[p.id].house)} house, ${p.bad.length ? listOf(p.bad) : DIGNITY[c.by[p.id].dignity]}`, source: `${PD} 2.29 for the stone; the choice by house lords is modern practice`,
          }
        }),
        { type: "heading", text: "How they are worn" },
        { type: "table", head: ["Stone", "Planet", "Day to begin", "Traditional metal", "Simple mantra"], widths: [1.3, 0.9, 1.1, 1.6, 2.2], rows: [...good].map((id) => [STONES[id].stone, id, STONES[id].day, METAL[id as SevenPlanet], MANTRA[id as SevenPlanet]]) },
        { type: "text", soft: true, text: "Metals follow common jewellery practice. Fingers, weights and hours differ between teachers, so they are left to the astrologer you trust." },
        ...(avoid.length ? [{ type: "reading", title: "Stones usually avoided for this Lagna", mark: "care", paras: [`${listOf(avoid.map((id) => `${STONES[id].stone} (${id})`))}. ${avoid.length > 1 ? "These planets rule" : "This planet rules"} the 6th, 8th or 12th house and none of the 1st, 5th and 9th.`], because: avoid.map((id) => `${id} rules the ${listOf(housesOf(c, id).map(ordinal))}`).join("; "), source: "Modern practice; no text checked" } as Block] : []),
        { type: "heading", text: "All nine stones" },
        { type: "table", head: ["Planet", "Stone", "Sanskrit name", "Substitute", "For your chart"], widths: [0.9, 1.3, 1.3, 1.9, 1.4], rows: PLANET_IDS.map((id) => [id, STONES[id].stone, STONES[id].sanskrit, cap(STONES[id].substitute), good.has(id) ? "Suggested" : avoid.includes(id as SevenPlanet) ? "Usually avoided" : isNode(id) ? "Only with advice" : "No special role"]) },
        { type: "note", mark: "care", title: "Before you buy", text: GEM_NOTE },
      ],
    },
    gist: [{ title: "Gemstones", text: `${picks.map((p) => `${p.name.toLowerCase()} ${STONES[p.id].stone.toLowerCase()}`).join(", ").replace(/^./, (x) => x.toUpperCase())}. Stones are a belief, and none is needed.`, mark: "neutral" }],
  }
}
const METAL: Record<SevenPlanet, string> = { Sun: "Gold", Moon: "Silver", Mars: "Gold or copper", Mercury: "Gold", Jupiter: "Gold", Venus: "Silver or platinum", Saturn: "Silver" }
/** The widely used name mantras. */
const MANTRA: Record<SevenPlanet, string> = { Sun: "Om Suryaya Namah", Moon: "Om Chandraya Namah", Mars: "Om Mangalaya Namah", Mercury: "Om Budhaya Namah", Jupiter: "Om Gurave Namah", Venus: "Om Shukraya Namah", Saturn: "Om Shanaye Namah" }

// ---------------------------------------------------------------- Periods

const spans = (list: readonly DashaPeriod[], now: Date) => list.map((p) => ({ label: p.lord, start: p.start, end: p.end, color: PLANET_COLORS[periodPlanet(p)], now: Date.parse(p.start) <= now.getTime() && now.getTime() < Date.parse(p.end) }))
/** Periods that touch the life so far or to come: the first may begin before birth. */
const alive = (c: Ctx, list: readonly DashaPeriod[]) => list.filter((p) => Date.parse(p.end) > Date.parse(c.chart.meta.utc))
const lordsText = (c: Ctx, id: PlanetId) => {
  const rules = housesOf(c, id)
  const bad = burdens(c, id)
  return { rules, bad, strong: !bad.length }
}
function periodReading(c: Ctx, p: DashaPeriod, level: string): Block {
  const id = p.lord as PlanetId
  const { rules, bad, strong } = lordsText(c, id)
  // The verse gives Rahu a good side only when it stands with a benefic in a good house.
  const own: Saying = id === "Rahu" && !(![6, 8, 12].includes(c.f.house.Rahu) && PLANET_IDS.some((x) => x !== id && c.f.benefic[x] && c.f.sign[x] === c.f.sign.Rahu)) ? { ...PERIOD.Rahu, good: undefined } : PERIOD[id]
  return {
    type: "reading", title: `${id} ${level}: ${c.day(p.start)} to ${c.day(p.end)}`, mark: strong && own.good ? "good" : bad.length > 1 || !own.good ? "care" : "neutral",
    paras: [
      `By its nature, ${sentence(own)}`,
      ...(rules.length ? [strong ? `As lord of the ${listOf(rules.map(ordinal))}, and well placed, it is also said to bring ${rules.map((h) => LORD_PERIOD[h - 1].good).join("; ")}.` : `It rules the ${listOf(rules.map(ordinal))} (${rules.map(covers).join("; ")}). It is ${listOf(bad)}, and the text expects the good results of these houses only in part.`] : [`${id} rules no house. It is said to act like the planets it joins and the lord of its sign, ${SIGNS[c.f.sign[id]].lord}.`]),
    ],
    because: `${id} in the ${ordinal(c.f.house[id])} house, ${c.by[id].signName}, ${DIGNITY[c.by[id].dignity]}`,
    source: `${PD} ${own.verse}${rules.length ? `, ${rules.map((h) => LORD_PERIOD[h - 1].verse).join(", ")}, 20.14` : ""}`,
  }
}
function dashas(c: Ctx, full: boolean): Part {
  const { vimshottari, yogini, chara } = c.chart.dashas
  const mds = alive(c, vimshottari.periods)
  const [md, ad] = activePeriods(vimshottari.periods, c.now)
  const at = md ? mds.findIndex((x) => x.start === md.start) : -1
  const next = at >= 0 ? mds[at + 1] : mds[0]
  const upcoming = (md?.sub ?? []).filter((x) => Date.parse(x.start) > c.now.getTime()).slice(0, 2)
  const table = (list: readonly DashaPeriod[], head: string): Block => ({ type: "table", head: [head, "From", "To", "Years", "Now"], widths: [1.6, 1.3, 1.3, 0.8, 0.8], right: [3], rows: list.map((p) => [p.lord, c.day(p.start), c.day(p.end), p.years.toFixed(1), Date.parse(p.start) <= c.now.getTime() && c.now.getTime() < Date.parse(p.end) ? "Running" : ""]) })
  const subs = (p: DashaPeriod): Block[] => [{ type: "heading", text: `Sub-periods of ${p.lord}` }, { type: "table", head: ["Sub-period", "From", "To", "Lord stands in", "The planet is"], widths: [1.3, 1.2, 1.2, 1.2, 2], rows: (p.sub ?? []).map((x) => [x.lord, c.day(x.start), c.day(x.end), `${ordinal(c.f.house[x.lord as PlanetId])} house`, cap(burdens(c, x.lord as PlanetId).join(", ") || "Well placed")]) }]
  return {
    chapter: {
      id: "dashas", title: "Your planetary periods", intro: "The Vimshottari dasha divides 120 years among the nine planets, starting from the Moon's nakshatra at birth.",
      blocks: [
        { type: "timeline", spans: spans(mds, c.now) },
        table(mds, "Great period"),
        { type: "heading", text: "Reading the periods" },
        ...(full ? mds.map((p) => periodReading(c, p, "great period")) : [md, next].filter((x): x is DashaPeriod => !!x).map((p) => periodReading(c, p, "great period"))),
        ...(ad ? [periodReading(c, ad, `sub-period, running now`)] : []),
        ...(full ? mds : [md, next].filter((x): x is DashaPeriod => !!x)).flatMap(subs),
        ...(full ? [{ type: "heading", text: "Yogini dasha" } as Block, { type: "text", text: "A cycle of 36 years shared by eight yoginis." } as Block, table(alive(c, yogini.periods), "Yogini"), { type: "heading", text: "Chara dasha (Jaimini)" } as Block, { type: "text", text: `Periods of signs in K. N. Rao's method, running ${chara.direction} through the zodiac.` } as Block, table(chara.periods, "Sign")] : []),
        { type: "text", soft: true, text: "Dates depend on the Moon's exact place, so a birth time that is off by some minutes moves them by days or weeks." },
      ],
    },
    gist: md ? [{ title: `Running period: ${periodName(md.lord, ad?.lord)}`, text: `${md.lord} runs until ${c.day(md.end)}${ad ? `, its ${ad.lord} sub-period until ${c.day(ad.end)}` : ""}.${next ? ` ${next.lord} follows.` : ""}`, mark: lordsText(c, md.lord as PlanetId).strong ? "good" : "neutral" }] : [],
    dates: [...upcoming.map((x) => ({ from: x.start, to: x.end, what: `Sub-period ${periodName(md!.lord, x.lord)}` })), ...(next ? [{ from: next.start, to: next.end, what: `Great period of ${next.lord}` }] : [])],
  }
}

const PHASE = { rising: "Rising (12th from the Moon)", peak: "Peak (over the Moon)", setting: "Setting (2nd from the Moon)" }
function transits(c: Ctx, t: TransitReport): Part {
  const past = (iso: string) => Date.parse(iso) < c.now.getTime()
  const sade = (t.sadeSatiPeriods ?? []).filter((p) => !past(p.end))
  // Saturn can turn back into the last sign for some weeks: the same Sade Sati, so it ends after that.
  const stretchEnd = sade.reduce((end, p) => (Date.parse(p.start) - Date.parse(end) < 400 * 86_400_000 ? p.end : end), sade[0]?.end ?? "")
  const saturn = t.planets.find((p) => p.id === "Saturn")!
  const jupiter = t.planets.find((p) => p.id === "Jupiter")!
  const slow = t.planets.filter((p) => ["Saturn", "Jupiter", "Rahu", "Ketu"].includes(p.id) && p.nextIngress)
  return {
    chapter: {
      id: "transits", title: "Transits and Sade Sati", intro: `Where the planets stand on ${c.day(t.at)}, counted from your Lagna and from your Moon.`,
      blocks: [
        { type: "table", head: ["Planet", "Sign now", "From Lagna", "From Moon", "Own points", "Next sign change"], widths: [1, 1.3, 1, 1, 1, 2.2], right: [4], rows: t.planets.map((p) => [`${p.id}${p.retrograde && !isNode(p.id) ? " (R)" : ""}`, p.signName, ordinal(p.houseFromLagna), ordinal(p.houseFromMoon), p.bav === undefined ? "" : `${p.bav} of 8`, p.nextIngress ? `${sign(p.nextIngress.sign)} on ${c.day(p.nextIngress.at)}` : ""]) },
        { type: "text", soft: true, text: "Own points: the planet's Ashtakavarga points in the sign it is crossing. Four or more is counted as helpful." },
        { type: "heading", text: "Saturn and your Moon" },
        { type: "reading", title: t.sadeSati.active ? "Sade Sati is running" : "Sade Sati isn't running now", mark: t.sadeSati.active ? "care" : "good", paras: [t.sadeSati.active ? `Saturn is ${{ rising: "in the sign before your Moon", peak: "in your Moon's sign", setting: "in the sign after your Moon" }[t.sadeSati.phase!]}. Tradition speaks of about seven and a half years of heavier duties. It also says that patient work in this time lasts.` : `Saturn stands in the ${ordinal(saturn.houseFromMoon)} from your Moon.${t.kantakaShani ? " This is called Kantaka Shani, the 4th from the Moon: tradition advises patience at home." : t.ashtamaShani ? " This is called Ashtama Shani, the 8th from the Moon: tradition advises caution with risks." : ""}`], because: `Your Moon is in ${c.by.Moon.signName}; Saturn is now in ${saturn.signName}`, source: "Common practice" },
        { type: "heading", text: "Sade Sati dates, next 30 years" },
        sade.length ? { type: "table", head: ["Phase", "From", "To"], widths: [2.4, 1.4, 1.4], rows: sade.flatMap((s) => s.phases.map((p) => [PHASE[p.phase], c.day(p.start), c.day(p.end)])) } : { type: "text", text: "No Sade Sati begins in the next 30 years." },
        { type: "text", soft: true, text: "Saturn turns back for some months each year, so a phase can come in two parts." },
        { type: "heading", text: "Jupiter now" },
        { type: "reading", title: `Jupiter in the ${ordinal(jupiter.houseFromMoon)} from your Moon`, mark: [2, 5, 7, 9, 11].includes(jupiter.houseFromMoon) ? "good" : "neutral", paras: [[2, 5, 7, 9, 11].includes(jupiter.houseFromMoon) ? "This is one of the five places where Jupiter's transit is counted as helpful." : "This isn't one of the five places (2, 5, 7, 9, 11) where Jupiter's transit is counted as helpful.", ...(jupiter.vedha?.obstructedBy.length ? [`Its effect is said to be blocked at the moment by ${listOf(jupiter.vedha.obstructedBy)}.`] : [])], because: `Jupiter is now in ${jupiter.signName}`, source: "Gochara Phaladeepika ch. 22" },
      ],
    },
    gist: [{ title: t.sadeSati.active ? "Sade Sati is running" : "No Sade Sati now", text: sade[0] ? (t.sadeSati.active ? `This stretch lasts until ${c.day(stretchEnd)}.` : `The next one begins on ${c.day(sade[0].start)}.`) : "None begins in the next 30 years.", mark: t.sadeSati.active ? "care" : "good" }],
    dates: [...slow.map((p) => ({ from: p.nextIngress!.at, what: `${p.id} moves into ${sign(p.nextIngress!.sign)}` })), ...(sade[0] && !t.sadeSati.active ? [{ from: sade[0].start, to: stretchEnd, what: "Sade Sati" }] : [])],
  }
}

function yearly(c: Ctx, y: Varshaphala): Part {
  const v = contextOf({ chart: y.chart, now: c.now })
  const lagnaLord = lordOf(v.f, 1)
  const j = [1, 10, 11, 2, 7].map((h) => ({ h, ...judgeHouse(v, h) }))
  const next = new Date(y.pravesh)
  next.setUTCFullYear(next.getUTCFullYear() + 1)
  const m = y.muntha
  const helpful = [1, 2, 3, 5, 9, 10, 11].includes(m.house)
  return {
    chapter: {
      id: "yearly", title: `Your year from ${c.day(y.pravesh)}`, intro: "Varshphal: a chart for the moment when the Sun comes back to its place at your birth. It is read for one year.",
      blocks: [
        { type: "facts", rows: [["Year begins", `${c.day(y.pravesh)}, ${y.praveshLocal.slice(11, 16)}`], ["Age completed", String(y.age)], ["Lagna of the year", y.chart.ascendant.signName], ["Muntha", `${m.signName}, ${ordinal(m.house)} house`], ["Lord of Muntha", m.lord], ["Lord of the year's Lagna", lagnaLord]] },
        { type: "charts", perRow: 2, charts: [figure(y.chart, 1, "Chart of the year"), figure(c.chart, 1, "Birth chart")] },
        { type: "reading", title: `Muntha in the ${ordinal(m.house)} house`, mark: helpful ? "good" : "care", paras: [`The Muntha moves one sign each year from the birth Lagna. This year it draws attention to ${covers(m.house)}.`, helpful ? "By common Tajika practice this house is counted as helpful for it." : "By common Tajika practice this house asks for more care and patience."], because: `Age ${y.age}, counted from ${c.chart.ascendant.signName}`, source: "Common Tajika practice; no text checked" },
        { type: "heading", text: "Main houses of the year" }, ...j.map((x) => ({ ...houseReading(v, x.h), title: `${ordinal(x.h)} house this year: ${covers(x.h)}` })),
        { type: "heading", text: "Periods within the year (Mudda dasha)" },
        { type: "timeline", spans: spans(y.muddaDasha, c.now) },
        { type: "table", head: ["Period", "From", "To", "In the year's chart"], widths: [1.2, 1.3, 1.3, 2.4], rows: y.muddaDasha.map((p) => [p.lord, c.day(p.start), c.day(p.end), cap(burdens(v, p.lord as PlanetId).join(", ") || `Well placed, ${ordinal(v.f.house[p.lord as PlanetId])} house`)]) },
      ],
    },
    gist: [{ title: `This year: Muntha in the ${ordinal(m.house)}`, text: `The year from ${c.day(y.pravesh)} draws attention to ${covers(m.house)}.`, mark: helpful ? "good" : "neutral" }],
    dates: Date.parse(y.pravesh) > c.now.getTime() ? [{ from: y.pravesh, what: "New solar year" }] : [{ from: next.toISOString(), what: "Next solar return, about this day" }],
  }
}

// ---------------------------------------------------------------- Numbers

const numberBlock = (b: LoShuBlock): Block[] => [
  ...(b.paras.length || b.points?.length ? [{ type: "reading", title: b.title ?? "", mark: "neutral", paras: b.paras.length ? b.paras : b.points!.flatMap((p) => (p.label ? [`${p.label}: ${p.items.map((x) => x.replace(/\.$/, "")).join("; ")}.`] : p.items)) } as Block] : []),
  ...(b.paras.length && b.points?.length ? b.points.flatMap((p): Block[] => (p.items.length === 1 ? [{ type: "text", soft: true, text: `${p.label ? `${p.label}: ` : ""}${p.items[0]}` }] : [{ type: "text", soft: true, text: `${p.label}:` }, { type: "bullets", items: p.items }])) : []),
]
function numbers(c: Ctx, r: LoShu, part: "numerology" | "loshu" | "short"): Part[] {
  const res = r.result
  const of = (ids: string[]) => r.sections.filter((s) => ids.includes(s.id))
  const chapter = (s: LoShu["sections"][number]): Part => ({ chapter: { id: s.id, title: s.title, intro: s.intro, blocks: s.blocks.flatMap(numberBlock) } })
  const grid: Block[] = [
    { type: "square", counts: res.counts },
    { type: "facts", rows: [["Driver (Mulank)", String(res.driver.result)], ["Conductor (Bhagyank)", String(res.conductor.result)], ["Present", res.present.join(" ")], ["Missing", res.missing.join(" ") || "None"], ["Repeated", res.repeated.map((n) => `${n} (${res.counts[n]} times)`).join(", ") || "None"], ["Method", r.method.name]] },
    { type: "text", soft: true, text: r.method.summary },
  ]
  const gist: Highlight[] = [{ title: `Driver ${res.driver.result}, Conductor ${res.conductor.result}`, text: r.sections.find((s) => s.id === "synthesis")?.blocks.find((b) => b.id === "closing")?.paras[0] ?? "Your two main numbers.", mark: "neutral" }]
  const synthesis = of(["synthesis"])[0]
  const first = (title: string, blocks: Block[]): Part => ({ gist, chapter: { id: "numbers", title, intro: "Calculated from your date of birth alone.", blocks } })
  if (part === "short") return [first("Numerology", [...grid, ...(synthesis?.blocks ?? []).flatMap(numberBlock)])]
  if (part === "loshu") return [first("Your Lo Shu grid", grid), ...of(["synthesis", "missing", "repeated", "lines", "recommendations", "remedies"]).map(chapter)]
  const cell = (n: number) => r.cells.find((x) => x.n === n)
  const two = [...new Set([res.driver.result, res.conductor.result])].map((n): Part => ({
    chapter: { id: `number-${n}`, title: `${n === res.driver.result ? (n === res.conductor.result ? "Driver and Conductor" : "Driver") : "Conductor"} number ${n}`, blocks: (cell(n)?.blocks ?? []).filter((b) => b.id !== "now").flatMap(numberBlock) },
  }))
  return [first("Your numbers", grid), ...two, ...of(["personality", "career", "relationships", "money", "learning", "recommendations"]).map(chapter)]
}

// ---------------------------------------------------------------- Two charts

function match(c: Ctx, m: MatchResponse, partner: BirthChart): Part[] {
  const { total, kootas, verdict, notes, southIndian } = m.match
  const a = m.analysis
  const person = (chart: BirthChart, who: MatchResponse["boy"]): [string, string][] => [["Name", who.name], ["Born", contextOf({ chart, now: c.now }).day(`${chart.input.date}T12:00:00Z`)], ["Lagna", who.ascendant], ["Moon sign", who.moonSign], ["Nakshatra", `${who.nakshatra}, pada ${who.pada}`], ["Manglik", who.manglik.fromLagna || who.manglik.fromMoon ? "Yes, by common practice" : "No"]]
  const tone = { good: "good", hard: "care", note: "neutral" } as const
  const finding = (f: { tone: keyof typeof tone; text: string; source: string | null }, title: string): Block => ({ type: "reading", title, mark: tone[f.tone], paras: [f.text], source: f.source ?? "Common practice; no text checked" })
  return [
    {
      chapter: {
        id: "match", title: "The two charts", blocks: [
          { type: "charts", perRow: 2, charts: [figure(c.chart, 1, c.chart.input.name), figure(partner, 1, partner.input.name)] },
          { type: "heading", text: c.chart.input.name }, { type: "facts", rows: person(c.chart, m.boy) },
          { type: "heading", text: partner.input.name }, { type: "facts", rows: person(partner, m.girl) },
        ],
      },
      gist: [{ title: `${total} of 36 points`, text: verdict, mark: total >= 18 ? "good" : "care" }, { title: "Manglik", text: m.manglik.note, mark: m.manglik.compatible ? "good" : "care" },
        ...([["Full points", kootas.filter((k) => k.score === k.max), "good"], ["No points", kootas.filter((k) => k.score === 0), "care"]] as const).flatMap(([title, list, mark]) => (list.length ? [{ title, text: `${listOf(list.map((k) => k.name))}: ${list.map((k) => k.description.toLowerCase()).join("; ")}.`, mark }] : [])),
        ...(a ? [{ title: "Between the two charts", text: `${a.mutual.filter((f) => f.tone === "good").length} supporting placements and ${a.mutual.filter((f) => f.tone === "hard").length} that ask for adjustment.`, mark: "neutral" as const }] : []),
      ],
    },
    {
      chapter: {
        id: "kootas", title: "The 36 points (Ashtakoota)", intro: "Eight comparisons of the two Moons. 18 points or more is the usual line.",
        blocks: [
          { type: "bars", max: 1, bars: kootas.map((k) => ({ label: k.name, value: k.max ? k.score / k.max : 0, show: `${k.score} / ${k.max}`, tone: k.score === 0 ? "care" : k.score === k.max ? "good" : "neutral" })) },
          { type: "table", head: ["Koota", c.chart.input.name, partner.input.name, "Points", "What it compares"], widths: [1, 1.2, 1.2, 0.8, 2.8], rows: kootas.map((k) => [k.name, k.boy, k.girl, `${k.score} / ${k.max}`, k.description]) },
          ...(notes?.length ? [{ type: "bullets", items: notes } as Block] : []),
          ...(southIndian?.length ? [{ type: "heading", text: "South Indian checks" } as Block, { type: "table", head: ["Check", "Result", "Detail"], widths: [1.2, 1, 4], rows: southIndian.map((s) => [s.name, s.agrees ? "Agrees" : "Doesn't agree", s.detail]) } as Block] : []),
        ],
      },
    },
    ...(a ? [{
      chapter: {
        id: "balance", title: "Doshas and what balances them", blocks: [
          ...a.manglik.map((f) => finding(f, "Manglik")),
          ...([["Nadi dosha", a.nadi], ["Bhakoot dosha", a.bhakoot]] as const).flatMap(([name, d]): Block[] => [{ type: "reading", title: name, mark: d.present ? "care" : "good", paras: [d.present ? "It is present. These exceptions are taught:" : "It isn't present."] }, ...(d.present ? [{ type: "table", head: ["Exception", "Applies here", "Source"], widths: [3.6, 1, 1.6], rows: d.exceptions.map((e) => [e.text, e.applies ? "Yes" : "No", e.source ?? "Common practice"]) } as Block] : [])]),
          ...(a.navamsha.length ? [{ type: "heading", text: "Navamsa" } as Block, ...a.navamsha.map((f) => finding(f, "Navamsa"))] : []),
          ...(a.mutual.length ? [{ type: "heading", text: "Between the two charts" } as Block, ...a.mutual.map((f) => finding(f, "Mutual placement"))] : []),
        ] as Block[],
      },
    }] : []),
    ...(a ? ([[a.boy, c.chart.input.name], [a.girl, partner.input.name]] as const).map(([p, name], i): Part => ({
      chapter: { id: `person-${i}`, title: `Marriage in the chart of ${name}`, blocks: [
        { type: "facts", rows: [["7th house", p.seventh.sign], ["7th lord", `${p.seventh.lord}, ${ordinal(p.seventh.lordReading.house)} house`], ["Venus", `${p.venus.sign}, ${ordinal(p.venus.house)} house`], ["Jupiter", `${p.jupiter.sign}, ${ordinal(p.jupiter.house)} house`]] },
        ...[...p.seventh.findings, ...p.venus.findings, ...p.navamsha.findings].map((f) => finding(f, f.tone === "good" ? "A support" : f.tone === "hard" ? "A point for care" : "To know")),
        { type: "note", text: "Points and doshas are a tradition. Respect, honesty and the wishes of both people matter more than any score." },
      ] },
    })) : []),
  ]
}

/** The chapters of one kind of report, in reading order, without the summary, the dates and the method. */
export function partsOf(kind: ReportKind, data: ReportData): Part[] {
  const c = contextOf(data)
  const t = data.transits ? [transits(c, data.transits)] : []
  const y = data.year ? [yearly(c, data.year)] : []
  const n = (part: "numerology" | "loshu" | "short") => (data.numbers ? numbers(c, data.numbers, part) : [])
  switch (kind) {
    case "full": return [birth(c), nature(c), planets(c), houses(c), aspects(c), vargas(c), strengths(c), bindus(c), yogas(c, true), career(c), wealth(c), marriage(c), health(c), gems(c), dashas(c, true), ...t, ...y, ...n("short")]
    case "career": return [birth(c), career(c), strengths(c), dashas(c, false)]
    case "wealth": return [birth(c), wealth(c), bindus(c), dashas(c, false)]
    case "health": return [birth(c), health(c), strengths(c)]
    case "marriage": return [birth(c), marriage(c), dashas(c, false)]
    case "gemstone": return [birth(c), gems(c), strengths(c)]
    case "dasha": return [birth(c), dashas(c, true)]
    case "transits": return [birth(c), ...t, bindus(c)]
    case "yearly": return [birth(c), ...y]
    case "yogas": return [birth(c), yogas(c, true), aspects(c)]
    case "numerology": return n("numerology")
    case "loshu": return n("loshu")
    case "match": {
      if (!data.match || !data.partner) return []
      return isTurned(data.chart.input, data.partner.input) ? match(contextOf({ ...data, chart: data.partner }), data.match, data.chart) : match(c, data.match, data.partner)
    }
  }
}
