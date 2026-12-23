import { describe, expect, it } from "vitest"
import { festivalsBetween } from "../festivals"

/**
 * Dates printed by Drik Panchang for New Delhi, read on 2026-12-23 from its Hindu calendar, Ekadashi, Purnima and
 * Amavasya pages for 2026 and 2027. Where it lists a second day (Vaishnava, Gauna or Darsha), the first list is meant.
 */
const DELHI = { name: "New Delhi, India", latitude: 28.63576, longitude: 77.22445, timezone: "Asia/Kolkata" }
const PUBLISHED: Record<string, [string, string]> = {
  "makar-sankranti": ["2026-01-14", "2027-01-15"], "vasant-panchami": ["2026-01-23", "2027-02-11"], "maha-shivaratri": ["2026-02-15", "2027-03-06"], "holika-dahan": ["2026-03-03", "2027-03-21"],
  holi: ["2026-03-04", "2027-03-22"], "new-year": ["2026-03-19", "2027-04-07"], "rama-navami": ["2026-03-26", "2027-04-15"], "hanuman-jayanti": ["2026-04-02", "2027-04-20"],
  "akshaya-tritiya": ["2026-04-19", "2027-05-09"], "buddha-purnima": ["2026-05-01", "2027-05-20"], "vat-savitri": ["2026-05-16", "2027-06-04"], "ganga-dussehra": ["2026-05-25", "2027-06-13"],
  "rath-yatra": ["2026-07-16", "2027-07-05"], "guru-purnima": ["2026-07-29", "2027-07-18"], "hariyali-teej": ["2026-08-15", "2027-08-04"], "nag-panchami": ["2026-08-17", "2027-08-06"],
  "raksha-bandhan": ["2026-08-28", "2027-08-17"], janmashtami: ["2026-09-04", "2027-08-25"], "hartalika-teej": ["2026-09-14", "2027-09-03"], "ganesh-chaturthi": ["2026-09-14", "2027-09-04"],
  "anant-chaturdashi": ["2026-09-25", "2027-09-14"], navratri: ["2026-10-11", "2027-09-30"], "durga-ashtami": ["2026-10-19", "2027-10-07"], "maha-navami": ["2026-10-19", "2027-10-08"],
  dussehra: ["2026-10-20", "2027-10-09"], "sharad-purnima": ["2026-10-25", "2027-10-14"], "karwa-chauth": ["2026-10-29", "2027-10-18"], "ahoi-ashtami": ["2026-11-01", "2027-10-22"],
  dhanteras: ["2026-11-06", "2027-10-27"], "narak-chaturdashi": ["2026-11-08", "2027-10-28"], diwali: ["2026-11-08", "2027-10-29"], "govardhan-puja": ["2026-11-10", "2027-10-30"],
  "bhai-dooj": ["2026-11-11", "2027-10-31"], chhath: ["2026-11-15", "2027-11-04"], "kartika-purnima": ["2026-11-24", "2027-11-14"],
}
const EKADASHI: Record<string, [string, string][]> = {
  "2026": [["Shattila", "01-14"], ["Jaya", "01-29"], ["Vijaya", "02-13"], ["Amalaki", "02-27"], ["Papamochani", "03-15"], ["Kamada", "03-29"], ["Varuthini", "04-13"], ["Mohini", "04-27"], ["Apara", "05-13"], ["Padmini", "05-27"], ["Parama", "06-11"], ["Nirjala", "06-25"], ["Yogini", "07-10"], ["Devshayani", "07-25"], ["Kamika", "08-09"], ["Shravana Putrada", "08-23"], ["Aja", "09-07"], ["Parsva", "09-22"], ["Indira", "10-06"], ["Papankusha", "10-22"], ["Rama", "11-05"], ["Devutthana", "11-20"], ["Utpanna", "12-04"], ["Mokshada", "12-20"]],
  "2027": [["Saphala", "01-03"], ["Pausha Putrada", "01-18"], ["Shattila", "02-02"], ["Jaya", "02-17"], ["Vijaya", "03-04"], ["Amalaki", "03-18"], ["Papamochani", "04-02"], ["Kamada", "04-17"], ["Varuthini", "05-02"], ["Mohini", "05-16"], ["Apara", "06-01"], ["Nirjala", "06-14"], ["Yogini", "06-30"], ["Devshayani", "07-14"], ["Kamika", "07-29"], ["Shravana Putrada", "08-12"], ["Aja", "08-28"], ["Parsva", "09-11"], ["Indira", "09-26"], ["Papankusha", "10-11"], ["Rama", "10-25"], ["Devutthana", "11-10"], ["Utpanna", "11-24"], ["Mokshada", "12-09"], ["Saphala", "12-23"]],
}
const PURNIMA_2027 = ["01-22", "02-20", "03-22", "04-20", "05-20", "06-18", "07-18", "08-17", "09-15", "10-15", "11-14", "12-13"]
const AMAVASYA_2027 = ["01-07", "02-06", "03-08", "04-06", "05-06", "06-04", "07-04", "08-02", "08-31", "09-30", "10-29", "11-28", "12-27"]

describe("Hindu calendar, New Delhi", () => {
  const year = Object.fromEntries(["2026", "2027"].map((y) => [y, festivalsBetween(`${y}-01-01`, `${y}-12-31`, DELHI)]))
  it.each(["2026", "2027"])("festivals of %s fall on the published dates", (y) => {
    const got = year[y].filter((f) => f.kind === "festival")
    expect(Object.fromEntries(got.map((f) => [f.id, f.date]))).toEqual(Object.fromEntries(Object.entries(PUBLISHED).map(([id, d]) => [id, d[y === "2026" ? 0 : 1]])))
    expect(got).toHaveLength(Object.keys(PUBLISHED).length)
  })
  it.each(["2026", "2027"])("Ekadashis of %s have the published names and dates", (y) => {
    expect(year[y].filter((f) => f.kind === "ekadashi").map((f) => [f.name.replace(" Ekadashi", ""), f.date.slice(5)])).toEqual(EKADASHI[y])
  })
  it("Purnima and Amavasya of 2027", () => {
    const dates = (k: string) => year["2027"].filter((f) => f.kind === k).map((f) => f.date.slice(5))
    expect(dates("purnima")).toEqual(PURNIMA_2027)
    expect(dates("amavasya")).toEqual(AMAVASYA_2027)
  })
  it("tithi times are within two minutes of the published ones", () => {
    // Indian time, as printed.
    for (const [name, start, end] of [["Shattila Ekadashi", "2026-01-13T15:17", "2026-01-14T17:52"], ["Yogini Ekadashi", "2026-07-10T08:16", "2026-07-11T05:22"], ["Devutthana Ekadashi", "2026-11-20T07:15", "2026-11-21T06:31"]]) {
      const f = year["2026"].find((x) => x.name === name)!
      for (const [ours, printed] of [[f.start, start], [f.end!, end]]) expect(Math.abs(Date.parse(ours) - Date.parse(`${printed}:00+05:30`))).toBeLessThanOrEqual(120_000)
    }
  })
  it("gives the same answer for a short range as for a whole year", () => {
    for (const from of ["2026-05-10", "2026-11-05", "2027-03-15", "2027-09-25"]) {
      const to = new Date(Date.parse(from) + 9 * 86400000).toISOString().slice(0, 10)
      expect(festivalsBetween(from, to, DELHI)).toEqual(year[from.slice(0, 4)].filter((f) => f.date >= from && f.date <= to))
    }
  })
  it("uses the place: the same tithi can fall on another date", () => {
    const abroad = festivalsBetween("2026-11-01", "2026-11-30", { name: "San Francisco", latitude: 37.77, longitude: -122.42, timezone: "America/Los_Angeles" })
    const there = abroad.find((f) => f.id === "diwali")!
    expect(there.start).toBe(year["2026"].find((f) => f.id === "diwali")!.start)
    expect(["2026-11-07", "2026-11-08"]).toContain(there.date)
  })
})
