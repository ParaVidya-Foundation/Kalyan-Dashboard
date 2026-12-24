import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { LOCALES } from "@/lib/i18n/config"
import { addDictionary, intlTag, translate, type Params } from "@/lib/i18n/translate"
import { computeBirthChart } from "@/lib/astro/chart"
import { computeDay } from "@/lib/astro/day"
import { sadeSatiPeriods } from "@/lib/astro/predictive"
import { birthdayIn, instant, outsideQuiet, planNotices, SharedDays, type Subject } from "../plan"
import { writeText } from "../text"
import { DEFAULTS, type NoticeSettings } from "../types"

/** All people are made up. */
vi.setConfig({ testTimeout: 60_000 })
const place = { name: "Pune", latitude: 18.52, longitude: 73.86, timezone: "Asia/Kolkata" }
const input = { name: "Ana", gender: "female" as const, date: "1988-06-23", time: "06:15", place }
const who = (settings: Partial<NoticeSettings> = {}, birth: Subject["birth"] = { input }): Subject => ({ settings: { ...DEFAULTS, ...settings }, birth })
const shared = new SharedDays()
const plan = (s: Subject, now: string) => planNotices(s, Date.parse(now), shared)
const at = (local: string, zone = "Asia/Kolkata") => new Date(instant(local.slice(0, 10), local.slice(11), zone)).toISOString()
const text = (n: { data: { lines?: any[]; tz: string; date?: string } }) => (n.data.lines ?? []).map((l) => writeText(l, n.data.tz, undefined, undefined, n.data.date))

describe("what is planned", () => {
  it("the calendar of New Delhi without a place, and nothing personal without birth details", () => {
    const general = plan(who({}, null), "2027-06-22T20:00:00Z")
    expect(general.map((n) => n.key)).toEqual(plan(who({ place }, null), "2027-06-22T20:00:00Z").map((n) => n.key))
    const summary = general.find((n) => n.kind === "cal_summary")!
    expect(summary.data.place).toBe("New Delhi, India")
    expect(summary.data.lines!.at(-1)!.k).toBe("Times are for New Delhi until you choose where you live.")
    const kinds = new Set(plan(who({ place }, null), "2027-06-22T20:00:00Z").map((n) => n.kind))
    expect([...kinds].sort()).toEqual(["cal_summary", "own_transit"])
    const [transit] = plan(who({ place }, null), "2027-06-22T20:00:00Z").filter((n) => n.kind === "own_transit")
    expect(transit.data.lines!.every((l) => l.n === "sky")).toBe(true)
  })
  it("the same notices with the same keys, however often it is worked out", () => {
    const seen = new Map<string, string>()
    for (let h = 0; h < 96; h += 7)
      for (const n of plan(who(), new Date(Date.parse("2027-06-20T01:00:00Z") + h * 3600_000).toISOString())) {
        // Worked out later, a notice may only be later because its first moment has passed.
        if (seen.has(n.key)) expect(n.due >= seen.get(n.key)!).toBe(true)
        else seen.set(n.key, n.due)
      }
    expect(new Set(seen.keys()).size).toBe(seen.size)
    expect([...seen.keys()].filter((k) => k.startsWith("birthday"))).toEqual(["birthday:2027"])
  })
  it("the summary at the chosen hour, with the Panchang of the place", () => {
    const n = plan(who({ summaryTime: "08:30" }), "2026-12-24T01:00:00Z").find((x) => x.key === "day:2026-12-26")!
    expect(n.due).toBe(at("2026-12-26 08:30"))
    const day = computeDay("2026-12-26", place)
    const sunrise = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" }).format(Math.round(Date.parse(day.sunrise) / 60_000) * 60_000)
    expect(text(n)).toContainEqual(expect.stringContaining(`Sunrise ${sunrise}`))
    expect(n.title).toBe("Today: Sankashti Chaturthi")
    // The two kinds of statement are kept apart.
    const kind = (word: string) => n.data.lines!.find((l) => l.k.startsWith(word))!.n
    expect([kind("Sunrise"), kind("Tithi"), kind("Rahu Kalam"), kind("Abhijit")]).toEqual(["sky", "sky", "tradition", "tradition"])
  })
  it("another place has its own day", () => {
    const london = { name: "London", latitude: 51.5, longitude: -0.12, timezone: "Europe/London" }
    const n = plan(who({ place: london }), "2027-03-27T12:00:00Z").filter((x) => x.kind === "cal_summary").map((x) => x.due)
    // 28 March 2027: the clocks go forward, seven o'clock stays seven o'clock.
    expect(n.slice(1)).toEqual(["2027-03-28T06:00:00.000Z", "2027-03-29T06:00:00.000Z", "2027-03-30T06:00:00.000Z"])
    expect(n.length).toBeGreaterThanOrEqual(3)
  })
  it("birthday, also for the 29th of February", () => {
    expect(plan(who(), "2027-06-22T20:00:00Z").find((n) => n.key === "birthday:2027")).toMatchObject({ due: at("2027-06-23 07:00"), priority: 2 })
    expect([birthdayIn("2000-02-29", "2027"), birthdayIn("2000-02-29", "2028"), birthdayIn("1990-05-01", "2027")]).toEqual(["2027-02-28", "2028-02-29", "2027-05-01"])
  })
  it("a change of Dasha a week or a month before and on the day, at the moment the chart gives", () => {
    const mahas = computeBirthChart(input).dashas.vimshottari.periods
    const antar = mahas.flatMap((m) => m.sub!.slice(1).map((a) => ({ m, a }))).find(({ a }) => a.start > "2027")!
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(antar.a.start))
    const before = (days: number) => new Date(Date.parse(antar.a.start) - days * 86_400_000).toISOString()
    const keys = (now: string) => plan(who(), now).filter((n) => n.kind === "own_dasha").map((n) => n.key.split(":").at(-1))
    expect([keys(before(20)), keys(before(9)), keys(before(1.5))]).toEqual([[], ["soon"], ["soon", "day"]])
    const day = plan(who(), before(1.5)).find((n) => n.key.endsWith(":day"))!
    expect([day.due, day.title]).toEqual([at(`${date} 07:00`), `Your ${antar.m.lord} – ${antar.a.lord} Antardasha begins today`])
    const maha = mahas.find((m) => m.start > "2027")!
    const soon = plan(who(), new Date(Date.parse(maha.start) - 32 * 86_400_000).toISOString()).find((n) => n.key.startsWith("dasha:maha"))!
    expect(soon.title).toContain(`Your ${maha.lord} Mahadasha begins on`)
  })
  it("Saturn's change of sign, with Sade Sati as the transit page has it", () => {
    const [n] = plan(who(), "2027-06-01T00:00:00Z").filter((x) => x.kind === "own_transit")
    // Published for New Delhi: Saturn enters Aries on 3 June 2027 (Drik Panchang).
    expect([n.key, n.title]).toEqual(["transit:Saturn:2027-06-03", "Saturn enters Aries"])
    const moon = computeBirthChart(input).planets.find((p) => p.id === "Moon")!
    for (const sign of [0, 1, 2, 3, 11]) {
      const phase = sadeSatiPeriods(sign, new Date("2027-05-01"), new Date("2027-07-01"), "lahiri").length > 0
      // House of Aries from the Moon sign 12, 1 or 2 means Sade Sati runs once Saturn is there.
      expect([12, 1, 2].includes(((0 - sign + 12) % 12) + 1) || [12, 1, 2].includes(((11 - sign + 12) % 12) + 1)).toBe(phase)
    }
    expect(text(n).at(1)).toBe(`Counted from your Moon sign, this is house ${((0 - moon.sign + 12) % 12) + 1}.`)
  })
})

describe("choices", () => {
  it("a category that is off is never planned", () => {
    const now = "2027-06-22T20:00:00Z"
    expect(plan(who({ off: ["birthday", "dasha", "transits", "panchang", "muhurta", "festivals", "vrats", "holidays", "rahu"] }), now)).toEqual([])
    const only = plan(who({ off: ["panchang", "muhurta"] }), "2026-12-24T01:00:00Z").flatMap(text)
    expect(only.some((l) => /Tithi: |Rahu Kalam/.test(l))).toBe(false)
  })
  it("without the summary: special days only", () => {
    const list = plan(who({ summary: false }), "2026-12-24T01:00:00Z").filter((n) => n.kind.startsWith("cal"))
    expect(list.map((n) => n.key)).toEqual(["tomorrow:2026-12-25", "day:2026-12-25", "day:2026-12-26"])
  })
  it("never more than the daily limit, the important ones first", () => {
    const now = "2027-06-22T20:00:00Z"
    const two = plan(who({ dailyLimit: 2, off: [] }), now)
    const days = Map.groupBy(two, (n) => n.due.slice(0, 10))
    expect(Math.max(...[...days.values()].map((d) => d.length))).toBeLessThanOrEqual(2)
    expect(two.map((n) => n.key)).toContain("birthday:2027")
  })
  it("Rahu Kalam a quarter of an hour before, only when asked for", () => {
    expect(plan(who(), "2026-12-24T01:00:00Z").some((n) => n.kind === "cal_rahu")).toBe(false)
    const n = plan(who({ off: [] }), "2026-12-24T01:00:00Z").find((x) => x.key === "rahu:2026-12-25")!
    expect(Date.parse(computeDay("2026-12-25", place).rahuKalam.start) - Date.parse(n.due)).toBe(15 * 60_000)
  })
})

describe("quiet hours", () => {
  const quiet = { quiet: true, quietFrom: "22:00", quietTo: "07:00" }
  const zone = "Asia/Kolkata"
  const when = (due: string, expires: string, now = "2027-01-01 00:00", q = quiet) => {
    const r = outsideQuiet(instant(due.slice(0, 10), due.slice(11), zone), instant(expires.slice(0, 10), expires.slice(11), zone), q, zone, instant(now.slice(0, 10), now.slice(11), zone))
    return r && new Date(r).toISOString()
  }
  it("wait for the end, or come just before, or are left out", () => {
    expect(when("2027-01-05 12:00", "2027-01-05 20:00")).toBe(at("2027-01-05 12:00"))
    expect(when("2027-01-05 23:00", "2027-01-06 12:00")).toBe(at("2027-01-06 07:00"))
    expect(when("2027-01-05 05:00", "2027-01-05 09:00")).toBe(at("2027-01-05 07:00"))
    expect(when("2027-01-05 05:00", "2027-01-05 06:30")).toBe(at("2027-01-04 21:55"))
    expect(when("2027-01-05 05:00", "2027-01-05 06:30", "2027-01-05 01:00")).toBeNull()
    expect(when("2027-01-05 13:00", "2027-01-05 18:00", undefined, { quiet: true, quietFrom: "12:00", quietTo: "15:00" })).toBe(at("2027-01-05 15:00"))
    expect(when("2027-01-05 23:00", "2027-01-06 12:00", undefined, { ...quiet, quiet: false })).toBe(at("2027-01-05 23:00"))
    expect(when("2027-01-05 12:00", "2027-01-05 13:00", "2027-01-05 13:00")).toBeNull()
  })
  it("hold for everything planned", () => {
    const s = who({ off: [], quietFrom: "17:00", quietTo: "10:00" })
    const hours = plan(s, "2027-06-22T20:00:00Z").map((n) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hour12: false }).format(new Date(n.due))))
    expect(hours.length).toBeGreaterThan(5)
    expect(hours.every((h) => h >= 10 && h < 17)).toBe(true)
  })
})

describe("in every language", () => {
  it("no part of a notice stays in English", () => {
    const all = ["2026-12-24", "2027-01-14", "2027-03-04", "2027-06-01", "2027-06-22", "2027-10-21", "2027-10-28"].flatMap((d) => plan(who({ off: [], dailyLimit: 8 }), `${d}T20:00:00Z`))
    for (const locale of LOCALES.filter((l) => l !== "en")) {
      addDictionary(locale, JSON.parse(readFileSync(`locales/${locale}.json`, "utf8")))
      const tr = (t: string, p?: Params) => translate(locale, t, p)
      // Clock signs and the names of the places stay as they are.
      const left = all.flatMap((n) => [n.data.t!, ...n.data.lines!].map((l) => writeText(l, n.data.tz, tr, intlTag(locale), n.data.date))).filter((s) => /[A-Za-z]/.test(s.replace(/\b[AP]M\b/gi, "")))
      expect([locale, left.slice(0, 5)]).toEqual([locale, []])
    }
  })
})
