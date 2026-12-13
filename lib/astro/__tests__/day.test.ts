import { describe, expect, it } from "vitest"
import { computeDay, type DayPanchang } from "../day"
import { gradeDay } from "../muhurta"
import { zonedTimeToUtc } from "../time"
import ref from "./fixtures/day-panchang-drikpanchang.json"

const { place } = ref
const days = Object.entries(ref.days)

/**
 * Printed times are cut or rounded to the minute, so allow a minute and a half. Limb ends get two
 * minutes: this almanac runs up to about 35 s from Swiss Ephemeris, which the engine matches within 5 s.
 */
function near(actual: string | null | undefined, date: string, printed: string, label: string, tolerance = 90) {
  const [, plus, h, m] = /^(\+?)(\d\d):(\d\d)$/.exec(printed)!
  const [year, month, day] = date.split("-").map(Number)
  const want = zonedTimeToUtc({ year, month, day: day + (plus ? 1 : 0), hour: +h, minute: +m }, place.timezone).utc.getTime()
  const off = (Date.parse(actual ?? "") - want) / 1000
  expect(Math.abs(off), `${date} ${label}: ${actual} is ${Math.round(off)} s from ${printed}`).toBeLessThanOrEqual(tolerance)
}

describe("computeDay against a published almanac (New Delhi, one week)", () => {
  it.each(days)("%s", (date, want) => {
    const d = computeDay(date, place)
    near(d.sunrise, date, want.sun[0], "sunrise")
    near(d.sunset, date, want.sun[1], "sunset")
    near(d.moonrise, date, want.moon[0], "moonrise")
    near(d.moonset, date, want.moon[1], "moonset")
    const span = (s: { start: string; end: string } | null, w: string[], label: string) => {
      near(s?.start, date, w[0], `${label} start`)
      near(s?.end, date, w[1], `${label} end`)
    }
    span(d.rahuKalam, want.rahu, "Rahu Kalam")
    span(d.yamaganda, want.yama, "Yamaganda")
    span(d.gulikaKalam, want.gulika, "Gulika")
    expect(d.durMuhurtam).toHaveLength(want.dur.length)
    want.dur.forEach((w, i) => span(d.durMuhurtam[i], w, "Dur Muhurtam"))
    if (want.abhijit) span(d.abhijit, want.abhijit, "Abhijit")
    else expect(d.abhijit).toBeNull()
    for (const limb of ["tithi", "nakshatra", "yoga", "karana"] as const) {
      ;(want[limb] as [string, string][]).forEach(([name, end], i) => {
        expect(d[limb][i].name).toBe(name)
        near(d[limb][i].end, date, end, `${limb} ${name}`, 120)
      })
    }
  })

  const date = "2026-12-13"
  const sunday = computeDay(date, place)
  it("Choghadiya, Hora, lagna and Panchaka", () => {
    ref.sunday.choghadiya.forEach(([name, start], i) => {
      expect(sunday.choghadiya[i].name).toBe(name)
      near(sunday.choghadiya[i].start, date, start!, `choghadiya ${i}`)
    })
    ref.sunday.hora.forEach(([name, start], i) => {
      expect(sunday.hora[i].name).toBe(name)
      near(sunday.hora[i].start, date, start!, `hora ${i}`)
    })
    ref.sunday.lagnaEnds.forEach(([name, end], i) => {
      expect(sunday.lagna[i].name).toBe(name)
      near(sunday.lagna[i].end, date, end!, `lagna ${name}`)
    })
    expect(sunday.panchaka.map((p) => p.kind)).toEqual(ref.sunday.panchaka.map(([k]) => k))
    ref.sunday.panchaka.forEach(([k, start], i) => near(sunday.panchaka[i].start, date, start!, `panchaka ${k}`))
  })
})

const joined = (list: { start: string; end: string }[]) => list.slice(1).every((s, i) => s.start === list[i].end)

describe("computeDay anywhere", () => {
  const places = [
    place,
    { name: "London", latitude: 51.5, longitude: -0.13, timezone: "Europe/London" },
    { name: "Auckland", latitude: -36.85, longitude: 174.76, timezone: "Pacific/Auckland" },
    { name: "Los Angeles", latitude: 34.05, longitude: -118.24, timezone: "America/Los_Angeles" },
  ]
  it.each(places)("$name: every list covers sunrise to sunrise without gaps", (p) => {
    for (const date of ["2026-03-29", "2026-06-21", "2026-11-01", "2027-01-01"]) {
      const d = computeDay(date, p)
      for (const key of ["tithi", "nakshatra", "yoga", "karana", "lagna", "moonSign", "choghadiya", "hora", "panchaka"] as const) {
        const list = d[key]
        expect(Date.parse(list[0].start), `${key} start`).toBeLessThanOrEqual(Date.parse(d.sunrise))
        expect(Date.parse(list.at(-1)!.end), `${key} end`).toBeGreaterThanOrEqual(Date.parse(d.nextSunrise))
        if (["lagna", "moonSign", "panchaka"].includes(key)) expect(joined(list)).toBe(true)
      }
      const w = gradeDay(d)
      expect(joined(w)).toBe(true)
      expect([w[0].start, w.at(-1)!.end]).toEqual([d.sunrise, d.nextSunrise])
    }
  })
  it("first hora of the day belongs to the weekday lord, and so does tomorrow's after the 24th", () => {
    for (const [date] of days) {
      const d = computeDay(date, place)
      expect(d.hora[0].name).toBe(d.varaLord)
      expect(d.hora).toHaveLength(24)
    }
  })
  it("refuses polar day and night and impossible dates", () => {
    const tromso = { name: "Tromsø", latitude: 69.65, longitude: 18.96, timezone: "Europe/Oslo" }
    expect(() => computeDay("2026-06-21", tromso)).toThrow(/Sun doesn't rise/)
    expect(() => computeDay("2026-12-21", tromso)).toThrow(/Sun doesn't rise/)
    expect(() => computeDay("2026-02-30", place)).toThrow()
  })
})

describe("gradeDay", () => {
  const at = (d: DayPanchang, hhmm: string, person?: Parameters<typeof gradeDay>[1]) => {
    const [hour, minute] = hhmm.split(":").map(Number)
    const [year, month, day] = d.date.split("-").map(Number)
    const t = zonedTimeToUtc({ year, month, day, hour, minute }, place.timezone).utc.getTime()
    return gradeDay(d, person).find((w) => Date.parse(w.end) > t)!
  }
  const sunday = computeDay("2026-12-13", place)
  const monday = computeDay("2026-12-14", place)
  it("avoids the bad periods and names them", () => {
    expect(at(sunday, "16:20").grade).toBe("avoid")
    expect(at(sunday, "16:20").reasons.map((r) => r.name)).toEqual(expect.arrayContaining(["Rahu Kalam", "Dur Muhurtam"]))
    // Vishti karana runs until 16:47, whatever the Choghadiya says.
    expect(at(sunday, "11:00").reasons.map((r) => r.name)).toContain("Vishti karana (Bhadra)")
    expect(at(sunday, "11:00").grade).toBe("avoid")
  })
  it("gives Best to a clear Amrit Choghadiya, Good to a clear Shubh one and Mixed to a clear bad one", () => {
    // Sunday night: Amrit 19:08–20:51 and Panchaka Rahita 19:47–22:07; Char until 22:33; Rahita again from 00:24.
    expect(at(sunday, "20:00").grade).toBe("best")
    expect(at(sunday, "21:30").grade).toBe("good")
    expect(gradeDay(sunday).some((w) => w.grade === "mixed")).toBe(true)
  })
  it("lowers Good and Best to Mixed for a person whose tara is unfavourable, and never raises Avoid", () => {
    // Moon in Shravana (22): Janma tara for someone born in Shravana.
    const person = { nakshatra: 21, moonSign: 9 }
    expect(at(sunday, "20:00", person).grade).toBe("mixed")
    expect(at(sunday, "20:00", person).reasons.map((r) => r.name)).toContain("Janma tara")
    for (const d of [sunday, monday]) {
      for (const w of gradeDay(d).filter((x) => x.grade === "avoid")) {
        expect(gradeDay(d, person).some((x) => x.grade === "avoid" && x.start <= w.start && x.end >= w.end)).toBe(true)
      }
    }
  })
})
