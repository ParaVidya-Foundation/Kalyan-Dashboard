import { calculateLoShu, DIGITS, type Digit, type LoShuResult, type PlaneResult } from "./lo-shu"
import { SECTIONS, type Condition, type Content, type MethodItem, type NumberItem, type SectionId } from "./types"

/**
 * Builds the written report from a calculated grid and the content. Rules only: no model, no chance, no clock.
 * The same date, method and content always give the same report. Every block names the results it rests on.
 */

/** A calculated result that an interpretation rests on. */
export type Fact =
  | { kind: "count"; n: Digit; count: number }
  | { kind: "line"; name: string; numbers: readonly Digit[]; missing: Digit[] }
  | { kind: "driver"; n: Digit }
  | { kind: "conductor"; n: Digit }

export type Block = { id: string; title?: string; paras: string[]; points?: { label: string; items: string[] }[]; because: Fact[] }
export type Section = { id: string; title: string; intro?: string; blocks: Block[] }
export type CellState = "missing" | "single" | "repeated"
export type Cell = { n: Digit; count: number; state: CellState; name: string; position: string; blocks: Block[] }
export type Report = {
  schema: 1
  content: string
  method: Pick<MethodItem, "id" | "version" | "name" | "summary" | "rules" | "adds">
  result: LoShuResult
  /** In the order of the square: 4 9 2 / 3 5 7 / 8 1 6. */
  cells: Cell[]
  lines: { id: string; name: string; theme: string }[]
  sections: Section[]
  sources: { id: string; title: string; url?: string; note: string }[]
}

const TITLES: Record<SectionId, string> = {
  personality: "Personality",
  career: "Career and professional life",
  relationships: "Relationships and family",
  money: "Money and practical life",
  learning: "Learning and spirituality",
}
const INTROS: Partial<Record<SectionId, string>> = {
  career: "Tendencies to compare with your own experience. They don't say which job is right for you.",
  relationships: "How the pattern is read for closeness and family. It says nothing about how a relationship will turn out.",
  money: "Habits and organisation only. A birth date can't tell anybody how much they will earn or own.",
}

export const joinWords = (words: (string | number)[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`)
const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, name) => (name in values ? String(values[name]) : all))
const unique = <T>(items: T[]) => [...new Set(items)]

export function matches(when: Condition, r: LoShuResult): boolean {
  const line = (id: string) => r.planes.find((p) => p.id === id)
  return (
    (when.present ?? []).every((n) => r.counts[n] > 0) &&
    (when.missing ?? []).every((n) => r.counts[n] === 0) &&
    (when.repeated ?? []).every((n) => r.counts[n] > 1) &&
    (when.complete ?? []).every((id) => line(id)?.complete) &&
    (when.empty ?? []).every((id) => line(id)?.present.length === 0) &&
    (!when.driver?.length || when.driver.includes(r.driver.result)) &&
    (!when.conductor?.length || when.conductor.includes(r.conductor.result))
  )
}

/** How special a condition is: the ones that hold for fewer people are read first. */
const weight = (w: Condition) => 3 * ((w.driver?.length ? 1 : 0) + (w.conductor?.length ? 1 : 0)) + 2 * ((w.repeated?.length ?? 0) + (w.complete?.length ?? 0) + (w.empty?.length ?? 0)) + (w.missing?.length ?? 0)

const stateOf = (count: number): CellState => (count === 0 ? "missing" : count === 1 ? "single" : "repeated")

export function buildReport(date: string, methodId: string, content: Content): Report {
  const method = content.method.find((m) => m.id === methodId && m.enabled)
  if (!method) throw new Error("Unknown calculation method.")
  const r = calculateLoShu(date, method, content.plane)
  const num = Object.fromEntries(content.number.map((n) => [n.n, n])) as Record<Digit, NumberItem>
  const count = (n: Digit): Fact => ({ kind: "count", n, count: r.counts[n] })
  const driver: Fact = { kind: "driver", n: r.driver.result }
  const conductor: Fact = { kind: "conductor", n: r.conductor.result }
  const planeItem = (id: string) => content.plane.find((p) => p.id === id)!
  const line = (p: PlaneResult): Fact => ({ kind: "line", name: planeItem(p.id).name, numbers: p.numbers, missing: p.missing })
  const conditionFacts = (w: Condition): Fact[] => [
    ...unique([...(w.present ?? []), ...(w.missing ?? []), ...(w.repeated ?? [])]).map(count),
    ...unique([...(w.complete ?? []), ...(w.empty ?? [])]).flatMap((id) => r.planes.filter((p) => p.id === id)).map(line),
    ...(w.driver?.length ? [driver] : []),
    ...(w.conductor?.length ? [conductor] : []),
  ]

  // ---- The shape of the whole grid
  const top = Math.max(...DIGITS.map((n) => r.counts[n]))
  const dominant = top > 1 ? DIGITS.filter((n) => r.counts[n] === top) : []
  const complete = r.planes.filter((p) => p.complete)
  const near = r.planes.filter((p) => p.missing.length === 1)
  const closes = (n: Digit) => near.filter((p) => p.missing[0] === n)
  /** Missing numbers, the one that would complete the most lines first. */
  const gaps = [...r.missing].sort((a, b) => closes(b).length - closes(a).length || a - b)
  const keys = gaps.length && closes(gaps[0]).length ? gaps.filter((n) => closes(n).length === closes(gaps[0]).length) : []

  // ---- One reading per cell
  const repeatedText = (n: Digit) => (r.counts[n] === 2 ? num[n].repeated.two : r.counts[n] === 3 ? num[n].repeated.three : num[n].repeated.many)
  const cells: Cell[] = content.plane.length
    ? ([4, 9, 2, 3, 5, 7, 8, 1, 6] as Digit[]).map((n) => {
        const it = num[n]
        const state = stateOf(r.counts[n])
        const now: Block =
          state === "missing"
            ? { id: "now", title: "Missing in your grid", paras: [it.missing.meaning, it.missing.challenge], points: [{ label: "Habits that help", items: it.missing.habits }], because: [count(n)] }
            : state === "single"
              ? { id: "now", title: "Once in your grid", paras: [it.single], because: [count(n)] }
              : { id: "now", title: "Repeated in your grid", paras: [repeatedText(n), it.repeated.imbalance, it.repeated.constructive], because: [count(n)] }
        return {
          n, count: r.counts[n], state, name: it.name, position: it.position,
          blocks: [
            now,
            { id: "meaning", title: "Traditional meaning", paras: [it.meaning, it.tendencies], points: [{ label: "Strengths", items: it.strengths }, { label: "Possible challenges", items: it.challenges }], because: [] },
            { id: "behaviour", title: "In everyday behaviour", paras: [it.behaviour], because: [] },
            { id: "career", title: "Work", paras: [it.career], because: [] },
            { id: "relationships", title: "Relationships", paras: [it.relationships], because: [] },
            { id: "practical", title: "Putting it to use", paras: [it.practical, it.development], because: [] },
          ],
        }
      })
    : []

  // ---- Parts of life
  const carriers = unique<Digit>([...dominant, r.driver.result, r.conductor.result]).filter((n) => r.counts[n] > 0 || n === r.driver.result)
  const life = SECTIONS.map((id): Section => {
    const blocks: Block[] = content.aspect
      .filter((a) => a.section === id)
      .sort((a, b) => a.order - b.order)
      .map((a) => ({
        id: a.id, title: a.title, because: a.readings.map((x) => count(x.n)),
        paras: a.readings.map((x) => (r.counts[x.n] === 0 ? x.missing : r.counts[x.n] === 1 ? x.present : x.repeated)),
      }))
    if (id === "personality") {
      const strong = carriers.slice(0, 3)
      blocks.unshift(
        { id: "overall", title: "Overall tendencies", paras: [`Driver ${r.driver.result}: ${num[r.driver.result].tendencies}`, ...dominant.filter((n) => n !== r.driver.result).slice(0, 1).map((n) => `Repeated ${n}: ${num[n].tendencies}`), `Conductor ${r.conductor.result}: ${num[r.conductor.result].meaning}`], because: [driver, ...dominant.slice(0, 1).map(count), conductor] },
        {
          id: "strengths", title: "Strengths and what asks for attention", paras: [], because: [...strong.map((n) => (n === r.driver.result ? driver : n === r.conductor.result ? conductor : count(n))), ...complete.slice(0, 2).map(line), ...gaps.slice(0, 2).map(count)],
          points: [
            { label: "Natural strengths", items: unique([...strong.flatMap((n) => num[n].strengths.slice(0, 2)), ...complete.slice(0, 2).map((p) => planeItem(p.id).strengths)]) },
            { label: "Worth developing on purpose", items: unique([...strong.slice(0, 2).map((n) => num[n].challenges[0]), ...gaps.slice(0, 3).map((n) => num[n].missing.growth)]) },
          ],
        },
      )
    }
    return { id, title: TITLES[id], intro: INTROS[id], blocks }
  })

  // ---- Missing and repeated numbers
  const missing: Section = {
    id: "missing", title: "Missing numbers",
    intro: r.missing.length ? "An empty cell isn't a fault. The tradition reads it as a quality that needs practice because it doesn't come by itself." : "No number is missing from your grid.",
    blocks: gaps.map((n) => ({
      id: `missing-${n}`, title: num[n].name, because: [count(n), ...closes(n).map(line)],
      paras: [num[n].missing.meaning, num[n].missing.challenge, `Where to grow: ${num[n].missing.growth.charAt(0).toLowerCase()}${num[n].missing.growth.slice(1)}`],
      points: [{ label: "Habits to try", items: num[n].missing.habits }],
    })),
  }
  const repeated: Section = {
    id: "repeated", title: "Repeated numbers",
    intro: r.repeated.length ? "A repeated number is read as louder, not better. Strength and imbalance come from the same place." : "No number appears more than once in your grid.",
    blocks: [...r.repeated].sort((a, b) => r.counts[b] - r.counts[a] || a - b).map((n) => ({
      id: `repeated-${n}`, title: num[n].name, because: [count(n)], paras: [repeatedText(n), num[n].repeated.imbalance],
      points: [{ label: "A good use for it", items: [num[n].repeated.constructive] }],
    })),
  }
  const lines: Section = {
    id: "lines", title: "The eight lines",
    intro: "Three rows, three columns and two diagonals. A line is complete when all three of its numbers are in the grid.",
    blocks: r.planes.map((p) => {
      const it = planeItem(p.id)
      return {
        id: p.id, title: it.name, because: [line(p)], paras: [it.meaning, p.complete ? it.complete : p.present.length ? it.partial : it.empty],
        points: [{ label: "Strengths", items: [it.strengths] }, { label: "Possible challenges", items: [it.challenges] }, { label: "In practice", items: [it.suggestion] }],
      }
    }),
  }

  // ---- The whole grid read as one pattern
  const say = (id: string, values: Record<string, string | number> = {}) => {
    const t = content.template.find((x) => x.id === id)
    return t ? [fill(t.text, values)] : []
  }
  const lineList = (list: PlaneResult[]) => joinWords(list.map((p) => `${planeItem(p.id).name} (${p.numbers.join("-")})`))
  const essences = (list: Digit[]) => list.map((n) => `${num[n].essence} (${n})`).join(", ")
  const dv = { driver: r.driver.result, conductor: r.conductor.result, driverEssence: num[r.driver.result].essence, conductorEssence: num[r.conductor.result].essence }
  const pairNumbers = unique<Digit>([r.driver.result, r.conductor.result])
  // Only the date's own digits count here: a method that adds Driver and Conductor would always "support" them.
  const inDate = (n: Digit) => r.placed.some((x) => x.digit === n && x.from === "date")
  const held = pairNumbers.filter(inDate)
  const open = pairNumbers.filter((n) => !inDate(n))
  const opening =
    dominant.length === 0
      ? say("opening-even", { presentCount: r.present.length })
      : dominant.length === 1
        ? say("opening-focus", { presentCount: r.present.length, dominant: dominant[0], dominantCount: top, dominantEssence: num[dominant[0]].essence })
        : say("opening-several", { presentCount: r.present.length, dominantList: joinWords(dominant), dominantCount: top, dominantEssence: essences(dominant) })
  const tension = r.planes
    .flatMap((p) => p.missing.length === 1 ? p.present.filter((n) => r.counts[n] > 1).map((strong) => ({ p, strong, weak: p.missing[0] })) : [])
    .sort((a, b) => r.counts[b.strong] - r.counts[a.strong] || closes(b.weak).length - closes(a.weak).length)[0]
  const lean = complete.length ? complete.slice(0, 2).map((p) => `the ${planeItem(p.id).name}`) : dominant.length ? dominant.slice(0, 2).map((n) => num[n].essence) : [num[r.present[0]].essence]
  const synthesis: Section = {
    id: "synthesis", title: "Your grid as one pattern",
    intro: "The numbers read together: what is loud, what is linked, what is open, and how these act on each other.",
    blocks: [
      { id: "weight", title: "Where the weight lies", paras: opening, because: (dominant.length ? dominant : r.present).map(count) },
      {
        id: "pair", title: "Driver and Conductor", because: [driver, conductor],
        paras: [...say(dv.driver === dv.conductor ? "pair-same" : "pair", dv), ...(held.length ? say("pair-grounded", { inGrid: `your date itself holds ${joinWords(held)}` }) : []), ...(open.length ? say("pair-open", { notInGrid: joinWords(open) }) : [])],
      },
      {
        id: "links", title: "How the numbers connect", because: (complete.length ? complete : near).map(line),
        paras: [
          ...(complete.length ? say("lines-complete", { lines: lineList(complete) }) : say("lines-none")),
          ...(near.length > 1 ? say("lines-near", { count: near.length, lines: lineList(near) }) : []),
        ],
      },
      keys.length
        ? {
            id: "key", title: "What would link the most", because: keys.flatMap((n) => [count(n), ...closes(n).map(line)]),
            paras: keys.length === 1 ? say("key-one", { key: keys[0], lines: lineList(closes(keys[0])), keyEssence: num[keys[0]].essence }) : say("key-several", { keys: joinWords(keys), keyEssence: essences(keys) }),
          }
        : { id: "key", title: "What would link the most", because: r.missing.map(count), paras: r.missing.length ? [] : say("no-missing") },
      ...(tension ? [{ id: "tension", title: "Where two qualities pull", because: [count(tension.strong), count(tension.weak), line(tension.p)], paras: say("tension", { line: planeItem(tension.p.id).name, strong: tension.strong, weak: tension.weak, strongEssence: num[tension.strong].essence, weakEssence: num[tension.weak].essence }) }] : []),
      ...content.combination.filter((c) => matches(c.when, r)).sort((a, b) => weight(b.when) - weight(a.when)).slice(0, 5).map((c) => ({ id: c.id, title: c.title, paras: [c.text], because: conditionFacts(c.when) })),
      { id: "closing", title: "In short", because: [], paras: gaps.length ? say("closing", { lean: joinWords(lean), grow: num[gaps[0]].essence }) : say("closing-full", { lean: joinWords(lean) }) },
    ].filter((b) => b.paras.length),
  }

  // ---- What to do with it
  const focus = unique<Digit>([...gaps.slice(0, 3), ...dominant.slice(0, 1), r.driver.result]).slice(0, 4)
  const practice = (id: "exercise" | "question" | "work" | "talk", title: string): Block => ({ id, title, paras: [], points: [{ label: "", items: focus.map((n) => num[n].practice[id]) }], because: focus.map((n) => (r.counts[n] ? (n === r.driver.result ? driver : count(n)) : count(n))) })
  const recommendations: Section = {
    id: "recommendations", title: "Practical recommendations", intro: "Everyday advice, chosen by your open and your strongest numbers. Nothing here needs to be bought. Pick one or two.",
    blocks: [
      practice("exercise", "Exercises"), practice("question", "Questions to think about"), practice("work", "Work and learning"), practice("talk", "Talking with others"),
      ...content.recommendation.filter((x) => matches(x.when, r)).slice(0, 4).map((x) => ({ id: x.id, title: x.title, paras: [x.text], because: conditionFacts(x.when) })),
    ],
  }
  const remedies = content.remedy.filter((x) => matches(x.when, r))
  const used = unique([...method.sources, ...content.number.flatMap((n) => n.sources), ...content.plane.flatMap((p) => p.sources), ...content.aspect.flatMap((a) => a.sources), ...remedies.flatMap((x) => x.sources)])

  return {
    schema: 1,
    content: content.version,
    method: { id: method.id, version: method.version, name: method.name, summary: method.summary, rules: method.rules, adds: method.adds },
    result: r,
    cells,
    lines: content.plane.map(({ id, name, theme }) => ({ id, name, theme })),
    sections: [
      synthesis, ...life, missing, repeated, lines, recommendations,
      ...(remedies.length ? [{ id: "remedies", title: "Traditional remedies", intro: "Beliefs handed down in the tradition. There is no evidence that they change events, and none of them is necessary.", blocks: remedies.map((x) => ({ id: x.id, title: x.title, paras: [x.text, `Tradition: ${x.tradition}`], because: conditionFacts(x.when) })) }] : []),
    ],
    sources: content.source.filter((s) => used.includes(s.id)),
  }
}

/** DDMMYYYY as people in India write it. */
export const showDate = (iso: string) => iso.split("-").reverse().join("/")
