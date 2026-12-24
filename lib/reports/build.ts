import { ENGINE_VERSION } from "@/lib/astro/version"
import { signOfHouse } from "@/lib/astro/prediction/facts"
import { listOf, ordinal } from "@/lib/viz/planets"
import { REPORTS_VERSION, reportInfo, type ReportKind } from "./catalog"
import { contextOf, figure, judgeHouse, partsOf, type Moment, type Part, type ReportData } from "./chapters"
import type { Block, Chapter, ReportDoc } from "./doc"

export type { ReportData } from "./chapters"

/** Reports that rest on the date of birth alone, not on a chart. */
const NUMBERS: readonly ReportKind[] = ["numerology", "loshu"]
/** What must be calculated for a report, besides the birth chart. */
export const NEEDS: Record<ReportKind, readonly ("transits" | "predictions" | "year" | "numbers" | "match")[]> = {
  full: ["transits", "predictions", "year", "numbers"],
  career: ["predictions"], marriage: ["predictions"], transits: ["transits"], yearly: ["year"], numerology: ["numbers"], loshu: ["numbers"], match: ["match"],
  wealth: [], health: [], gemstone: [], dasha: [], yogas: [],
}

/** Chapters in one place each, in the order of the first report that has them. */
function merge(kinds: readonly ReportKind[], data: ReportData): Part[] {
  const seen = new Map<string, Part>()
  for (const kind of kinds)
    for (const p of partsOf(kind, data)) {
      const had = seen.get(p.chapter.id)
      // The longer version of a chapter wins, at the place of the first.
      if (!had || p.chapter.blocks.length > had.chapter.blocks.length) seen.set(p.chapter.id, p)
    }
  return [...seen.values()]
}

const unique = <T,>(list: T[], key: (x: T) => string) => list.filter((x, i) => list.findIndex((y) => key(y) === key(x)) === i)

/** Advice that follows from this chart: what is strong, what is pressed, and the next dates. */
function advice(kinds: readonly ReportKind[], data: ReportData, dates: Moment[]): Chapter {
  const blocks: Block[] = []
  if (kinds.some((k) => !NUMBERS.includes(k) && k !== "match")) {
    const c = contextOf(data)
    const houses = Array.from({ length: 12 }, (_, i) => ({ h: i + 1, ...judgeHouse(c, i + 1), points: data.chart.ashtakavarga.sav[signOfHouse(c.f, i + 1)] }))
    const top = [...houses].filter((x) => x.mark === "good").sort((a, b) => b.points - a.points).slice(0, 2)
    const low = [...houses].filter((x) => x.mark === "care").sort((a, b) => a.points - b.points).slice(0, 2)
    for (const x of top) blocks.push({ type: "reading", title: `Build on the ${ordinal(x.h)} house`, mark: "good", paras: [DO[x.h - 1].build], because: `More supports than pressures, and ${x.points} Ashtakavarga points` })
    for (const x of low) blocks.push({ type: "reading", title: `Give time to the ${ordinal(x.h)} house`, mark: "care", paras: [DO[x.h - 1].tend], because: `More pressures than supports, and ${x.points} Ashtakavarga points` })
  }
  const next = dates.find((d) => Date.parse(d.from) > data.now.getTime())
  blocks.push({
    type: "bullets",
    items: [
      ...(next ? [`Note the next date in this report, ${contextOf(data).day(next.from)} (${next.what}), and compare it with what really happens.`] : []),
      ...(data.chart.meta.warnings?.length ? ["Check the birth time first. This report carries a warning about it."] : []),
      ...(kinds.every((k) => NUMBERS.includes(k)) ? [] : ["If your birth time is a guess, use Birth Time Rectification in Kalyan before you rely on divisional charts or exact dates."]),
      "Take the readings as questions to think about. Where they don't fit your life, trust your life.",
      "For health, law and money, ask a qualified person.",
    ],
  })
  return { id: "advice", title: "Recommendations", intro: "Everyday suggestions drawn from the strongest and the most pressed parts of this report. The wording is Kalyan's own and comes from no text.", blocks }
}
const DO: { build: string; tend: string }[] = [
  { build: "Your own initiative is a resource. Begin the thing you have been putting off.", tend: "Look after sleep, food and exercise first. Everything else rests on them." },
  { build: "Skills with money and words come more easily. Set a savings goal and keep it in writing.", tend: "Keep a simple record of income and spending, and speak slowly when a talk about money gets heated." },
  { build: "Courage and practice pay off. Take up a skill that needs daily repetition.", tend: "Take small brave steps, and stay in touch with brothers, sisters and neighbours." },
  { build: "Home is a source of strength. Invest time in family, study and the place where you live.", tend: "Make one corner of your home calm, and plan property matters without hurry." },
  { build: "Creativity and learning are well supported. Study, teach or make something of your own.", tend: "Give time to children and to play, and check big risks with someone sober." },
  { build: "You can solve problems that others avoid. Use this in service and in daily routines.", tend: "Settle debts and disputes early, and keep health check-ups regular." },
  { build: "Partnership brings out your best. Work with others, and say what you value in them.", tend: "Listen first, and put agreements in writing." },
  { build: "You can deal with deep change. Research and long studies suit you.", tend: "Keep papers, insurance and shared money in order, and avoid needless risks." },
  { build: "Teachers, travel and faith open doors. Ask someone experienced to guide you.", tend: "Keep promises to teachers and elders, and make time for what you believe in." },
  { build: "Work is seen. Take on responsibility that is a little larger than what you know.", tend: "Choose one work goal for the year and review it each month." },
  { build: "Friends and networks bring gains. Tell people what you are working towards.", tend: "Choose friends with care, and don't count on income before it arrives." },
  { build: "Rest, solitude and giving restore you. Plan them as firmly as you plan work.", tend: "Watch small spending and late nights. Both add up here." },
]

function method(kinds: readonly ReportKind[], data: ReportData): Chapter {
  const { meta } = data.chart
  const numbers = kinds.filter((k) => NUMBERS.includes(k))
  const stars = kinds.some((k) => !NUMBERS.includes(k))
  return {
    id: "method", title: "Method, sources and limits",
    blocks: [
      ...(stars ? [
        { type: "heading", text: "How it was calculated" },
        { type: "facts", rows: [["Zodiac", `Sidereal, ${meta.ayanamsaName}`], ["Houses", "Whole signs from the Lagna"], ["Lunar nodes", meta.nodeType === "true" ? "True node" : "Mean node"], ["Dasha year", !meta.dashaYear || meta.dashaYear === "julian" ? "365.25 days" : cap(meta.dashaYear)], ["Engine", `Kalyan ${ENGINE_VERSION}`], ["Report rules", `Version ${REPORTS_VERSION}`]] },
      ] as Block[] : []),
      { type: "heading", text: "Sources" },
      {
        type: "bullets", items: [
          ...(stars ? ["Mantreswara, Phaladeepika, translated by V. Subrahmanya Sastri (2nd ed., Bangalore 1950). Chapter and verse are given with each reading. The readings are paraphrased, not quoted.", "Brihat Parashara Hora Shastra (BPHS), for strengths, points, dashas and some yogas.", "B. V. Raman, Three Hundred Important Combinations, Part I (1947), for yogas marked with its combination number. Rules are paraphrased, not quoted."] : []),
          ...(numbers.length || (kinds.includes("full") && data.numbers) ? (data.numbers?.sources ?? []).map((s) => `${s.title}${s.note ? `: ${s.note}` : ""}`) : []),
          ...(stars ? ["Where no text could be checked, the reading says so."] : []),
        ],
      },
      { type: "heading", text: "What was left out" },
      { type: "text", text: "Old texts also predict the length of life, death, childlessness, disfigurement and the loss of relatives. Kalyan makes no such prediction. It can't be known from a chart, and it does harm." },
      { type: "heading", text: "Limits" },
      { type: "bullets", items: ["Astrology and numerology are traditions. There is no scientific proof that they predict events.", ...(stars ? ["A birth time that is off by four minutes moves the Lagna by about one degree. The higher divisional charts and the dates of periods change with it."] : []), "Nothing in this report is medical, legal or financial advice."] },
    ],
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const SUMMARY_MAX = 8
/** The whole report. Several kinds together make one combined report without repeated chapters. */
export function buildDoc(kinds: readonly ReportKind[], data: ReportData): ReportDoc {
  const c = contextOf(data)
  const parts = merge(kinds, data)
  const nowMs = data.now.getTime()
  const dates = unique(parts.flatMap((p) => p.dates ?? []), (d) => `${d.from}${d.what}`).filter((d) => Date.parse(d.to ?? d.from) > nowMs).sort((a, b) => a.from.localeCompare(b.from)).slice(0, 18)
  const gist = parts.flatMap((p) => p.gist ?? []).slice(0, kinds.includes("full") ? 14 : SUMMARY_MAX)
  const one = kinds.length === 1
  const info = kinds.map(reportInfo)
  const { input } = data.chart
  const onlyNumbers = kinds.every((k) => NUMBERS.includes(k))
  const chapters: Chapter[] = [
    { id: "summary", title: "Summary", intro: "The main points on one page. Each is explained in its own chapter.", blocks: [{ type: "cards", items: gist }] },
    ...parts.map((p) => p.chapter),
    ...(dates.length ? [{ id: "dates", title: "Important dates", intro: "Dates from the periods and transits in this report. They mark when a traditional rule applies, not when something will happen.", blocks: [{ type: "table", head: ["From", "To", "What"], widths: [1.2, 1.2, 3.6], rows: dates.map((d) => [c.day(d.from), d.to ? c.day(d.to) : "", d.what]) } as Block] }] : []),
    advice(kinds, data, dates),
    method(kinds, data),
  ]
  return {
    title: one ? info[0].name : "Combined Report",
    subtitle: one ? info[0].summary : listOf(info.map((i) => i.name.replace(/ Report.*$/, ""))),
    person: kinds.length === 1 && kinds[0] === "match" && data.partner ? `${input.name} and ${data.partner.input.name}` : input.name,
    born: kinds.length === 1 && kinds[0] === "match" ? "" : onlyNumbers ? c.day(`${input.date}T12:00:00Z`) : `${c.day(`${input.date}T12:00:00Z`)}, ${input.time.slice(0, 5)}, ${input.place.name}`,
    cover: onlyNumbers && data.numbers ? { counts: data.numbers.result.counts } : { chart: figure(data.chart, 1, "") },
    made: c.day(data.now),
    chapters,
  }
}
