import { describe, expect, it } from "vitest"
import people from "./fixtures/rectification-people.json"
import { computeBirthChart } from "../chart"
import { SIGNS, VIMSHOTTARI_ORDER, VIMSHOTTARI_YEARS, type PlanetId } from "../constants"
import { activePeriods, charaDasha, expandVimshottari, type CharaInput } from "../dasha"
import { angles, ascendantAt, makeContext } from "../ephemeris"
import { DEG, angleDiff, norm360 } from "../math"
import { pranapadaLongitude, rectify, type RectificationResult } from "../rectification/engine"
import { charaAt, charaKarakas, charaYears, signAspects } from "../rectification/jaimini"
import { houseOfCusps, lordsOf, placidusCusps } from "../rectification/kp"
import { EVENT_KINDS, ruleOf, SETTINGS } from "../rectification/rules"
import { vargaSign } from "../varga"
import { rectificationSchema, type RectificationInput } from "../rectification/schema"

const PLACE = { name: "Pune", latitude: 18.5204, longitude: 73.8567, timezone: "Asia/Kolkata" }
/** A made-up person. */
const REQUEST: RectificationInput = {
  birth: { name: "Example", gender: "female", date: "1984-03-09", place: PLACE },
  window: { mode: "around", time: "14:20", minutes: 30 },
  events: [
    { kind: "education", date: "2005-06-15", precision: "months" },
    { kind: "job", date: "2006-08-01", precision: "day" },
    { kind: "marriage", date: "2010-12-05", precision: "day" },
    { kind: "child", date: "2013-02-19", precision: "day" },
    { kind: "property", date: "2016-07-01", precision: "year" },
    { kind: "father-loss", date: "2019-10-11", precision: "day" },
  ],
  methods: ["parashari", "kp", "jaimini"],
}
const at = (r: RectificationResult, m = 0) => r.methods[m]

describe("KP", () => {
  it("places the cusps at thirds of their own semi-arcs", () => {
    for (const [iso, lat, lon] of [["1984-03-09T08:50:00Z", 18.52, 73.86], ["1982-06-21T20:03:00Z", 51.52, -0.17], ["2001-01-05T03:00:00Z", -33.9, 151.2], ["1990-07-01T12:00:00Z", 0, 0]] as const) {
      const ctx = makeContext(new Date(iso))
      const a = angles(ctx, lat, lon)
      const [asc, mc] = [norm360(a.ascendant + ctx.trueAyanamsa), norm360(a.midheaven + ctx.trueAyanamsa)]
      const cusps = placidusCusps(a.ramc, ctx.trueObliquity, lat, asc, mc)!
      // Restated from the definition: hour angle of the point as a share of its own semi-arc.
      const eps = ctx.trueObliquity * DEG
      const arc = (l: number) => {
        const dec = Math.asin(Math.sin(l * DEG) * Math.sin(eps))
        const ra = Math.atan2(Math.sin(l * DEG) * Math.cos(eps), Math.cos(l * DEG)) / DEG
        const day = Math.acos(-Math.tan(lat * DEG) * Math.tan(dec)) / DEG
        return { east: angleDiff(ra, a.ramc), day }
      }
      const share = (h: number) => arc(cusps[h - 1]).east / arc(cusps[h - 1]).day
      expect(share(10)).toBeCloseTo(0, 6)
      expect(share(11)).toBeCloseTo(1 / 3, 6)
      expect(share(12)).toBeCloseTo(2 / 3, 6)
      expect(share(1)).toBeCloseTo(1, 6)
      for (const [h, third] of [[2, 1], [3, 2]] as const) { const { east, day } = arc(cusps[h - 1]); expect((east - day) / (180 - day)).toBeCloseTo(third / 3, 6) }
      for (let h = 0; h < 12; h++) expect(norm360(cusps[(h + 1) % 12] - cusps[h]), `house ${h + 1}`).toBeLessThan(90)
      for (let h = 0; h < 12; h++) expect(houseOfCusps(cusps[h] + 1e-6, cusps)).toBe(h + 1)
    }
    expect(placidusCusps(100, 23.44, 69.65, 0, 0)).toBeNull()
  })

  it("divides each star into subs in the Vimshottari proportions", () => {
    let lon = 0
    for (let star = 0; star < 27; star++)
      for (let i = 0; i < 9; i++) {
        const sub = VIMSHOTTARI_ORDER[(star + i) % 9]
        const width = ((360 / 27) * VIMSHOTTARI_YEARS[sub]) / 120
        for (const x of [lon + 1e-7, lon + width / 2, lon + width - 1e-7]) expect(lordsOf(x)).toEqual({ sign: SIGNS[Math.floor(x / 30)].lord, star: VIMSHOTTARI_ORDER[star % 9], sub })
        lon += width
      }
    expect(lon).toBeCloseTo(360, 9)
  })
})

describe("Jaimini", () => {
  it("knows which signs see each other", () => {
    const sees = (n: string) => SIGNS.filter((s) => signAspects(SIGNS.findIndex((x) => x.name === n), s.index)).map((s) => s.name)
    expect(sees("Aries")).toEqual(["Leo", "Scorpio", "Aquarius"])
    expect(sees("Taurus")).toEqual(["Cancer", "Libra", "Capricorn"])
    expect(sees("Gemini")).toEqual(["Virgo", "Sagittarius", "Pisces"])
  })
  it("finds the same Chara Dasha as the full calculation", () => {
    for (const time of ["02:10", "09:45", "14:20", "21:05"]) {
      const chart = computeBirthChart({ ...REQUEST.birth, time })
      const input: CharaInput = { ascSign: chart.ascendant.sign, planetSigns: Object.fromEntries(chart.planets.map((p) => [p.id, p.sign])) as never, planetDegrees: Object.fromEntries(chart.planets.map((p) => [p.id, p.degree])) as never }
      const birth = Date.parse(chart.meta.utc)
      const full = charaDasha(input, new Date(birth)).periods
      const quick = charaYears(input)
      for (let age = 0.3; age < 100; age += 3.7) expect(charaAt(quick, age).map((s) => SIGNS[s].name)).toEqual(activePeriods(full, new Date(birth + age * 365.25 * 86400000)).map((p) => p.lord))
    }
    expect(Object.values(charaKarakas({ Sun: 1, Moon: 29, Mars: 5, Mercury: 6, Jupiter: 7, Venus: 8, Saturn: 9, Rahu: 30, Ketu: 30 }))).toEqual(["Moon", "Saturn", "Venus", "Jupiter", "Mercury", "Mars", "Sun"])
  })
})

it("Pranapada moves one sign in 15 palas (6 minutes)", () => {
  expect(pranapadaLongitude(10, 6)).toBeCloseTo(40)
  expect(pranapadaLongitude(40, 6)).toBeCloseTo(310) // Taurus, fixed: +240
  expect(pranapadaLongitude(70, 12)).toBeCloseTo(250) // Gemini, dual: +120
  expect(pranapadaLongitude(10, 72)).toBeCloseTo(10)
})

describe("the search", () => {
  const result = rectify(REQUEST)
  it("gives the same answer every time", () => expect(rectify(REQUEST)).toEqual(result))

  it("agrees with the chart engine at every time it reports", () => {
    for (const m of result.methods)
      for (const w of m.windows) {
        const chart = computeBirthChart({ ...REQUEST.birth, date: w.best.date, time: w.best.time })
        expect(Date.parse(chart.meta.utc)).toBe(Date.parse(w.best.utc))
        expect(w.best.ascendant.sign).toBe(chart.ascendant.signName)
        expect(w.best.ascendant.degree).toBeCloseTo(chart.ascendant.degree, 3)
        for (const [d, sign] of Object.entries(w.best.vargas)) expect(sign, d).toBe(SIGNS[chart.vargas[d].ascendantSign].name)
      }
    const lead = at(result).windows[0]
    const chart = computeBirthChart({ ...REQUEST.birth, date: lead.best.date, time: lead.best.time })
    const periods = expandVimshottari(chart.dashas.vimshottari.periods, 3)
    for (const e of lead.events) {
      const day = Date.parse(`${REQUEST.events[e.event].date}T06:30:00Z`)
      const [md, ad, pd] = activePeriods(periods, new Date(day)).map((p) => p.lord)
      expect(e.tests.find((t) => t.id === "mahadasha")!.lord).toBe(md)
      expect(e.tests.find((t) => t.id === "antardasha")!.lord).toBe(ad)
      if (REQUEST.events[e.event].precision !== "year") expect(e.tests.find((t) => t.id === "pratyantardasha")!.lord).toBe(pd)
    }
    // Every reason given is true of that chart.
    const by = Object.fromEntries(chart.planets.map((p) => [p.id, p])) as Record<PlanetId, (typeof chart.planets)[number]>
    for (const e of lead.events) for (const t of e.tests.filter((x) => /dasha$/.test(x.id))) for (const l of t.links!) {
      const p = by[t.lord as PlanetId]
      const lord = chart.houses[l.house - 1].lord
      if (l.how === "in") expect(p.house).toBe(l.house)
      if (l.how === "owns") expect(lord).toBe(p.id)
      if (l.how === "with") expect(p.sign).toBe(by[lord].sign)
      if (l.how === "aspects") expect(chart.aspects.some((a) => a.from === p.id && a.toHouse === l.house)).toBe(true)
    }
  })

  it("finds every change of the ascendants", () => {
    const start = Date.parse(result.window.start.utc)
    for (const what of ["D1", "D9", "D10", "D7", "D12", "D24"]) {
      const d = Number(what.slice(1)) as 9
      let last = -1
      const seen: number[] = []
      for (let s = 0; s <= 3600; s += 5) {
        const chart = computeSign(start + s * 1000, d)
        if (last >= 0 && chart !== last) seen.push(s / 60)
        last = chart
      }
      const found = result.changes.filter((c) => c.what === what)
      expect(found.length, what).toBe(seen.length)
      found.forEach((c, i) => expect(Math.abs(c.minute - seen[i])).toBeLessThan(0.11))
    }
  })

  it("keeps methods apart and only uses events they have a rule for", () => {
    expect(result.methods.map((m) => m.method)).toEqual(["parashari", "kp", "jaimini"])
    const alone = rectify({ ...REQUEST, methods: ["parashari"] })
    // Other methods add cuts to the scan, never points.
    expect(at(alone).windows[0].score).toBeCloseTo(at(result).windows[0].score, 0)
    expect(at(result, 2).used).toEqual([0, 1, 2, 3])
    for (const m of result.methods) {
      expect(m.windows.reduce((s, w) => s + w.stability, 0)).toBeLessThanOrEqual(1 + 1e-9)
      for (const w of m.windows) for (const e of w.events) for (const t of e.tests) expect(t.hit >= 0 && t.hit <= 1 && t.usual >= 0 && t.usual <= 1).toBe(true)
    }
  })

  it("says so when the evidence is thin", () => {
    const one = at(rectify({ ...REQUEST, events: [REQUEST.events[2]], methods: ["parashari"] }))
    expect(one.confidence).toBe("inconclusive")
    expect(one.reasons).toEqual(expect.arrayContaining(["few-events", "few-areas"]))
    const same = at(rectify({ ...REQUEST, window: { mode: "around", time: "14:20", minutes: 1 }, methods: ["jaimini"] }))
    expect(same.confidence).toBe("inconclusive")
  })

  it("has a rule for every kind of event, inside the houses", () => {
    for (const k of EVENT_KINDS) for (const h of [...ruleOf(k).parashari.houses, ...(ruleOf(k).kp?.houses ?? [])]) expect(h >= 1 && h <= 12).toBe(true)
  })
})
const computeSign = (ms: number, d: 9) => vargaSign(ascendantAt(new Date(ms), PLACE.latitude, PLACE.longitude), d)

describe("clocks and places", () => {
  const events = REQUEST.events.slice(0, 3)
  const ask = (birth: Partial<RectificationInput["birth"]>, window: RectificationInput["window"], methods: RectificationInput["methods"] = ["parashari"]) => rectify({ ...REQUEST, birth: { ...REQUEST.birth, ...birth }, window, events, methods })
  const NEW_YORK = { name: "New York", latitude: 40.7128, longitude: -74.006, timezone: "America/New_York" }
  it("handles summer time: a repeated hour, a missing hour and a stretch across the change", () => {
    const twice = ask({ date: "1985-10-27", place: NEW_YORK }, { mode: "around", time: "01:30", minutes: 15 })
    expect(twice.notices.map((n) => n.code)).toContain("ambiguous-time")
    const missing = ask({ date: "1985-04-28", place: NEW_YORK }, { mode: "around", time: "02:30", minutes: 15 })
    expect(missing.notices.map((n) => n.code)).toContain("missing-time")
    const across = ask({ date: "1985-10-27", place: NEW_YORK }, { mode: "range", from: "00:30", to: "03:30" })
    expect(across.window.minutes).toBe(240)
    expect(across.notices.map((n) => n.code)).toContain("clock-change")
  })
  it("uses the clocks of the time: Indian war time, local time typed by hand", () => {
    expect(ask({ date: "1943-06-01" }, { mode: "around", time: "12:00", minutes: 5 }).recorded!.utc).toBe("1943-06-01T05:30:00.000Z")
    const own = ask({ date: "1943-06-01", utcOffsetMinutes: 291.5 }, { mode: "around", time: "12:00", minutes: 5 })
    expect(own.recorded).toMatchObject({ utc: "1943-06-01T07:08:30.000Z", time: "12:00:00" })
    expect(ask({ date: "1943-06-01" }, { mode: "around", time: "12:00", minutes: 5 }).notices[0].code).toBe("historical-india-time")
  })
  it("crosses midnight", () => {
    const r = ask({}, { mode: "around", time: "00:10", minutes: 30 })
    expect(r.window.start).toMatchObject({ date: "1984-03-08", time: "23:40:00" })
    expect(ask({}, { mode: "range", from: "22:00", to: "01:00" }).window).toMatchObject({ minutes: 180, end: { date: "1984-03-10" } })
  })
  it("leaves KP out where its cusps don't exist", () => {
    const r = ask({ place: { name: "Tromsø", latitude: 69.65, longitude: 18.96, timezone: "Europe/Oslo" } }, { mode: "around", time: "10:00", minutes: 10 }, ["parashari", "kp"])
    expect(r.methods.map((m) => m.method)).toEqual(["parashari"])
    expect(r.notices.map((n) => n.code)).toEqual(expect.arrayContaining(["no-kp", "polar-latitude"]))
  })
  it("refuses impossible requests", () => {
    const bad = (patch: object) => rectificationSchema.safeParse({ ...REQUEST, ...patch }).success
    expect(bad({})).toBe(true)
    expect(bad({ events: [] })).toBe(false)
    expect(bad({ methods: [] })).toBe(false)
    expect(bad({ events: [{ kind: "marriage", date: "1980-01-01", precision: "day" }] })).toBe(false)
    expect(bad({ window: { mode: "around", time: "14:20", minutes: 5000 } })).toBe(false)
  })
})

/** Documented births and events. Prints where the recorded time ranks; it does not claim the method finds it. */
describe("public figures", () => {
  const requests = people.people.map((p) => ({ id: p.id, time: p.time, birth: p.birth as RectificationInput["birth"], events: p.events.map(([kind, date]) => ({ kind, date, precision: "day" })) as RectificationInput["events"] }))
  it.each(requests)("$id: the recorded time is scored, and the grade follows the published limits", ({ id, birth, time, events }) => {
    const began = performance.now()
    const r = rectify({ birth, events, window: { mode: "around", time, minutes: 120 }, methods: ["parashari", "kp", "jaimini"] })
    const took = Math.round(performance.now() - began)
    for (const m of r.methods) {
      console.log(`${id} ±2 h ${m.method}: recorded time ${m.recorded!.score.toFixed(1)}, ${(m.recorded!.higher * 100).toFixed(0)}% of the stretch higher; ${m.random.asGood}/200 random sets as good; ${m.confidence}`)
      if ((m.random.asGood + 1) / 201 > SETTINGS.weak.randomShare) expect(m.confidence).toBe("inconclusive")
    }
    console.log(`${id}: ${r.candidates} charts, ${took} ms`)
    expect(r.methods.every((m) => m.recorded)).toBe(true)
  })
  it("scans a whole day in reasonable time", () => {
    const { birth, events } = requests[1]
    for (const methods of [["parashari"], ["parashari", "kp", "jaimini"]] as const) {
      const began = performance.now()
      const r = rectify({ birth, events, window: { mode: "range", from: "00:00", to: "00:00" }, methods: [...methods] })
      const took = performance.now() - began
      console.log(`whole day, ${methods.join("+")}: ${r.candidates} charts, ${Math.round(took)} ms, ${JSON.stringify(r).length} characters`)
      expect(took).toBeLessThan(30_000)
    }
  }, 60_000)
})
