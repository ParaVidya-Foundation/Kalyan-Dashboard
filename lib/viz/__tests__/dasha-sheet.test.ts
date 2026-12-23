import { describe, expect, it } from "vitest"
import { computeBirthChart } from "@/lib/astro/chart"
import { activePeriods, expandVimshottari, vimshottariChildren, yoginiChildren } from "@/lib/astro/dasha"
import { chainAt, daysOf, lifeSpan, remembered, sheetDate, shown, within } from "../dasha-sheet"

const chart = computeBirthChart({ name: "Example", gender: "other", date: "2004-06-08", time: "10:30", place: { name: "Delhi", latitude: 28.61, longitude: 77.21, timezone: "Asia/Kolkata" } })
const { vimshottari, yogini, chara } = chart.dashas
const span = lifeSpan(chart.meta.utc, 365.25)

describe("Dasha sheet", () => {
  it("shows birth to 120 years, without gaps, in every system", () => {
    for (const { periods } of [vimshottari, yogini, chara]) {
      const parts = shown(periods, span).map((p) => within(p, span)!)
      expect(parts[0].from).toBe(span.from)
      for (let i = 1; i < parts.length; i++) expect(parts[i].from).toBe(parts[i - 1].to)
      expect(parts.at(-1)!.to).toBeLessThanOrEqual(span.to)
    }
    // Yogini and Chara go on for 120 years; Vimshottari's cycle began before birth.
    expect(within(shown(yogini.periods, span).at(-1)!, span)!.to).toBe(span.to)
    expect(within(shown(chara.periods, span).at(-1)!, span)!.to).toBe(span.to)
  })
  it("leaves out what ended before birth", () => {
    const first = vimshottari.periods[0].sub!
    expect(shown(first, span).every((p) => Date.parse(p.end) > span.from)).toBe(true)
    expect(within({ ...first[0], start: "1990-01-01T00:00:00.000Z", end: "1991-01-01T00:00:00.000Z" }, span)).toBeNull()
  })
  it("uses the engine's sub-periods, worked out once", () => {
    let calls = 0
    const children = remembered((p) => (calls++, vimshottariChildren(p)))
    const antar = vimshottari.periods[2].sub![3]
    expect(children(antar)).toBe(children(antar))
    expect(calls).toBe(1)
    expect(children(antar)).toEqual(expandVimshottari(vimshottari.periods, 3)[2].sub![3].sub)
  })
  it("finds the running periods like the engine", () => {
    const at = Date.parse("2026-12-23T00:00:00Z")
    expect(chainAt(vimshottari.periods, at, 3, remembered(vimshottariChildren)).map((p) => p.lord)).toEqual(activePeriods(expandVimshottari(vimshottari.periods, 3), new Date(at)).map((p) => p.lord))
    expect(chainAt(yogini.periods, at, 3, remembered(yoginiChildren))).toHaveLength(3)
    expect(chainAt(vimshottari.periods, Date.parse("1900-01-01"), 3, remembered())).toEqual([])
  })
  it("writes days and dates as a printed Kundli does", () => {
    expect(sheetDate(Date.UTC(2004, 5, 8, 4, 5))).toBe("08-06-2004")
    expect(sheetDate(Date.UTC(2004, 5, 8, 4, 5), true)).toBe("08-06-2004 04:05")
    // Seven years of Mars, sixteen of 120 for Jupiter.
    const mars = vimshottari.periods.find((p) => p.lord === "Mars")!
    expect(daysOf(mars.sub!.find((p) => p.lord === "Jupiter")!)).toBe(Math.round((7 * 16 * 365.25) / 120))
  })
})
