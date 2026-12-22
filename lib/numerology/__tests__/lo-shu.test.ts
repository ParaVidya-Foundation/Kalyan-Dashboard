import { describe, expect, it } from "vitest"
import { BUILT_IN } from "../content"
import { calculateLoShu, DIGITS, parseBirthDate, SQUARE, type Digit } from "../lo-shu"
import { buildReport, matches } from "../report"
import { KIND_IDS, KINDS, mergeContent } from "../types"

const [dateOnly, withBoth] = BUILT_IN.method
const calc = (date: string, method = dateOnly) => calculateLoShu(date, method, BUILT_IN.plane)
const done = (r: ReturnType<typeof calc>) => r.planes.filter((p) => p.complete).map((p) => p.id)

describe("the square", () => {
  it("adds up to 15 in every row, column and diagonal, and holds the eight lines", () => {
    const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].map((l) => l.map((i) => SQUARE[i]))
    for (const l of lines) expect(l.reduce((a, b) => a + b, 0)).toBe(15)
    const key = (l: readonly number[]) => [...l].sort().join("")
    expect(BUILT_IN.plane.map((p) => key(p.numbers)).sort()).toEqual(lines.map(key).sort())
  })
})

describe("the brief's example, 23/06/1988", () => {
  const r = calc("1988-06-23")
  it("gives the expected grid", () => {
    expect(SQUARE.map((n) => String(n).repeat(r.counts[n]))).toEqual(["", "9", "2", "3", "", "", "88", "1", "6"])
    expect(r.missing).toEqual([4, 5, 7])
    expect(r.repeated).toEqual([8])
    expect(done(r)).toEqual(["practical"])
  })
  it("gives Driver 5 and Conductor 1 with the working", () => {
    expect(r.driver).toMatchObject({ compound: 5, result: 5, steps: [{ terms: [2, 3], sum: 5 }] })
    expect(r.conductor).toMatchObject({ compound: 37, result: 1, steps: [{ sum: 37 }, { terms: [3, 7], sum: 10 }, { terms: [1, 0], sum: 1 }] })
  })
  it("adds Driver and Conductor only with the other method", () => {
    const both = calc("1988-06-23", withBoth)
    expect(both.placed.slice(-2)).toEqual([{ digit: 5, from: "driver" }, { digit: 1, from: "conductor" }])
    expect([both.counts[5], both.counts[1], both.missing]).toEqual([1, 2, [4, 7]])
    expect(done(both)).toEqual(["practical", "will", "silver"])
  })
})

/** Worked out by hand. The second method's last row was read from magicofnumbers.in on 2026-12-22. */
const FIXTURES: [date: string, grid: string, driver: number, conductor: number][] = [
  ["2000-01-01", "112", 1, 4],
  ["2000-02-29", "2229", 2, 6],
  ["2010-10-10", "1112", 1, 5],
  ["2020-02-20", "2222", 2, 8],
  ["1999-09-09", "199999", 9, 1],
  ["1911-11-11", "11111119", 2, 7],
  ["1995-06-05", "155699", 5, 8],
  ["1976-08-29", "1267899", 2, 6],
  ["1800-01-01", "1118", 1, 2],
]
describe("other dates", () => {
  it.each(FIXTURES)("%s", (date, grid, driver, conductor) => {
    const r = calc(date)
    expect(DIGITS.map((n) => String(n).repeat(r.counts[n])).join("")).toBe(grid)
    expect([r.driver.result, r.conductor.result]).toEqual([driver, conductor])
    expect(r.zeros + r.placed.length).toBe(8)
    expect([...r.present, ...r.missing].sort()).toEqual([...DIGITS])
  })
  it("agrees with the published calculator of the second method", () => {
    const r = calc("1995-06-05", withBoth)
    expect([r.counts[5], r.counts[9], r.counts[8], r.counts[1], r.counts[6], r.missing]).toEqual([3, 2, 1, 1, 1, [2, 3, 4, 7]])
  })
})

describe("the date", () => {
  const today = "2026-12-22"
  it.each(["2000-02-29", "2024-02-29", "2026-12-22", "1800-01-01"])("accepts %s", (d) => expect(parseBirthDate(d, today)).toBe(d))
  it.each(["", null, undefined, 19880623, "23/06/1988", "1988-6-23", "2023-02-29", "1900-02-29", "1988-13-01", "1988-04-31", "1988-00-10", "1988-01-00", "2026-12-23", "2099-01-01", "1799-12-31", "1988-06-23T00:00"])("refuses %s", (d) =>
    expect(() => parseBirthDate(d, today)).toThrow())
})

describe("the content", () => {
  it("fits its own schemas, and names only sources and lines that exist", () => {
    const ids = new Set(BUILT_IN.source.map((s) => s.id))
    const planes = new Set(BUILT_IN.plane.map((p) => p.id))
    for (const kind of KIND_IDS)
      for (const item of BUILT_IN[kind] as { id: string; sources?: string[]; when?: { complete?: string[]; empty?: string[] } }[]) {
        expect(KINDS[kind].safeParse(item).error?.issues, `${kind}/${item.id}`).toBeUndefined()
        for (const s of item.sources ?? []) expect(ids).toContain(s)
        for (const p of [...(item.when?.complete ?? []), ...(item.when?.empty ?? [])]) expect(planes).toContain(p)
      }
  })
  it("makes no promise and raises no fear", () => {
    expect(JSON.stringify(BUILT_IN)).not.toMatch(/guarantee|will become rich|you will marry|divorce|disease|illness|death|curse|scientifically proven/i)
  })
  it("uses a published change, ignores a broken one, and never loses a number", () => {
    const one = BUILT_IN.number[0]
    const next = mergeContent(BUILT_IN, [
      { kind: "number", key: one.id, data: { ...one, meaning: "Changed text." }, hidden: false },
      { kind: "number", key: "number-2", data: { id: "number-2" }, hidden: false },
      { kind: "number", key: "number-3", data: null, hidden: true },
      { kind: "combination", key: "depth-and-care", data: null, hidden: true },
    ], "v2")
    expect(next.number.find((n) => n.n === 1)!.meaning).toBe("Changed text.")
    expect(next.number.map((n) => n.n).sort()).toEqual([...DIGITS])
    expect(next.combination.some((c) => c.id === "depth-and-care")).toBe(false)
    expect(BUILT_IN.number[0].meaning).not.toBe("Changed text.")
  })
})

/** Every tenth day or so over two centuries, both methods. */
const spread = Array.from({ length: 700 }, (_, i) => new Date(Date.UTC(1830, 0, 1 + i * 101)).toISOString().slice(0, 10)).filter((d) => d <= "2026-12-22")

describe("the report", () => {
  it("is the same every time, and leaves no blank or unfilled place", () => {
    for (const date of spread)
      for (const m of BUILT_IN.method) {
        const report = buildReport(date, m.id, BUILT_IN)
        const text = JSON.stringify(report)
        expect(text).not.toMatch(/\{\w+\}|undefined|NaN/)
        for (const s of report.sections) for (const b of s.blocks) expect(b.paras.length + (b.points?.length ?? 0), `${date} ${s.id}/${b.id}`).toBeGreaterThan(0)
      }
    expect(buildReport("1988-06-23", "date-only", BUILT_IN)).toEqual(buildReport("1988-06-23", "date-only", BUILT_IN))
  })
  it("rests every block on results that are true for this grid", () => {
    for (const date of spread.slice(0, 200)) {
      const report = buildReport(date, "date-only", BUILT_IN)
      for (const s of report.sections)
        for (const b of s.blocks)
          for (const f of b.because) {
            if (f.kind === "count") expect(f.count).toBe(report.result.counts[f.n])
            else if (f.kind === "line") expect(f.missing).toEqual(f.numbers.filter((n) => !report.result.counts[n]))
            else expect(f.n).toBe(report.result[f.kind].result)
          }
      const unsupported = report.sections.filter((s) => s.id !== "remedies").flatMap((s) => s.blocks.filter((b) => !b.because.length && b.id !== "closing"))
      expect(unsupported.map((b) => b.id)).toEqual([])
    }
  })
  it("reads the example grid as a whole", () => {
    const s = buildReport("1988-06-23", "date-only", BUILT_IN).sections.find((x) => x.id === "synthesis")!
    const ids = s.blocks.map((b) => b.id)
    expect(ids).toEqual(expect.arrayContaining(["weight", "pair", "links", "key", "tension", "results-without-pause", "driver-five-missing", "closing"]))
    expect(s.blocks.find((b) => b.id === "weight")!.paras[0]).toContain("on 8, which appears 2 times")
    expect(s.blocks.find((b) => b.id === "key")!.paras[0]).toMatch(/^4 and 5 would each/)
  })
  it("differs between people", () => {
    const text = (d: string) => new Set(buildReport(d, "date-only", BUILT_IN).sections.flatMap((s) => s.blocks.flatMap((b) => b.paras)))
    const [a, b] = [text("1988-06-23"), text("2004-05-17")]
    expect([...a].filter((t) => b.has(t)).length / a.size).toBeLessThan(0.35)
  })
  it("refuses a method that is unknown or switched off", () => {
    expect(() => buildReport("1988-06-23", "nope", BUILT_IN)).toThrow()
    const off = { ...BUILT_IN, method: [dateOnly, { ...withBoth, enabled: false }] }
    expect(() => buildReport("1988-06-23", withBoth.id, off)).toThrow()
  })
  it("checks conditions against the grid", () => {
    const r = calc("1988-06-23")
    const yes = { missing: [4, 5] as Digit[], repeated: [8] as Digit[], complete: ["practical"], driver: [5] as Digit[] }
    expect(matches(yes, r)).toBe(true)
    expect(matches({ ...yes, conductor: [2] }, r)).toBe(false)
    expect(matches({ present: [4] }, r)).toBe(false)
  })
})
