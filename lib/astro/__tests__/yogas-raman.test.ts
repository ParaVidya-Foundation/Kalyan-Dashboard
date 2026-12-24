/** Yogas from B. V. Raman, Three Hundred Important Combinations, Part I (1947): the book's own example charts, then one built chart per rule. */
import { describe, expect, it } from "vitest"
import { LIBRARY } from "@/lib/library"
import { YOGA_LIBRARY, isDifficult, leadingYogas } from "../yoga-library"
import { computeBirthChart } from "../chart"
import type { PlanetId } from "../constants"
import type { BirthInput, PlanetPosition } from "../types"
import { detectBookYogas, yogasOf } from "../yogas-raman"

/** The book gives local mean time and uses Raman's ayanamsa. */
function bookChart(date: string, time: string, latitude: number, longitude: number) {
  const utc = new Date(Date.parse(`${date}T${time}:00Z`) - longitude * 240000).toISOString()
  const input = { name: "Example", gender: "male", date: utc.slice(0, 10), time: utc.slice(11, 19), place: { name: "Example", latitude, longitude, timezone: "UTC" } } as BirthInput
  return computeBirthChart(input, { ayanamsa: "raman" })
}

describe("the book's example charts", () => {
  it.each([
    ["31", "sankha", "1912-08-08", "19:15", 13, 77.58],
    ["47", "go", "1901-01-02", "20:00", 13, 77.58],
    ["45", "ravi", "1921-03-21", "12:00", 10, 77.58],
    ["48", "jaya", "1894-02-25", "08:55", 18.53, 73.88],
    ["66", "nabhasa-vihaga", "1910-11-01", "13:00", 13, 77.58],
    ["71", "nabhasa-vallaki", "1937-08-10", "16:57", 7, 79.75],
    ["72", "nabhasa-damini", "1916-10-11", "05:35", 13, 77.58],
    ["73", "nabhasa-damini", "1893-12-29", "19:00", 11, 78.67],
    ["74", "nabhasa-pasa", "1886-03-04", "23:30", 16.67, 81],
    ["75", "nabhasa-pasa", "1904-09-07", "13:50", 18.87, 72.58],
    ["76", "nabhasa-sula", "1921-12-08", "00:15", 51.5, -0.08],
    ["77", "nabhasa-yuga", "1923-10-09", "18:38", 10.97, 79.42],
    ["81", "dhana-fifth", "1897-06-30", "19:20", 8, 79.75],
    ["82", "dhana-fifth", "1906-09-05", "09:16", 25, 84],
    ["83", "dhana-fifth", "1891-08-20", "22:00", 19, 72.58],
    ["84", "dhana-fifth", "1927-08-30", "12:30", 23, 72.83],
    ["87", "bahudravyarjana", "1892-06-02", "10:16", 13, 77.58],
    ["89", "balya-dhana", "1945-04-25", "16:07", 18.87, 72.58],
  ])("chart %s shows %s", (_no, id, date, time, lat, lon) => {
    expect(bookChart(date, time, lat, lon).yogas.find((y) => y.id === id)?.present).toBe(true)
  })
})

type Place = Record<Exclude<PlanetId, "Ketu">, [sign: number, degree: number]>
const positions = (place: Place) => {
  const all = { ...place, Ketu: [(place.Rahu[0] + 6) % 12, place.Rahu[1]] as [number, number] }
  return (Object.keys(all) as PlanetId[]).map((id) => ({ id, sign: all[id][0], longitude: all[id][0] * 30 + all[id][1], degree: all[id][1], combust: false, retrograde: false })) as unknown as PlanetPosition[]
}
const BASE: Place = { Sun: [3, 10], Moon: [0, 10], Mars: [2, 10], Mercury: [4, 10], Jupiter: [5, 10], Venus: [8, 10], Saturn: [10, 10], Rahu: [1, 10] }
const has = (id: string, asc: number, over: Partial<Place>, options = {}) => detectBookYogas(asc, positions({ ...BASE, ...over }), options).find((y) => y.id === id)!.present
const shape = (asc: number, signs: number[]) => {
  const ids = ["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"] as const
  return detectBookYogas(asc, positions({ ...BASE, ...Object.fromEntries(ids.map((id, i) => [id, [signs[i % signs.length], 10]])) })).filter((y) => y.id!.startsWith("nabhasa-")).map((y) => y.id)
}

describe("rules, on and off", () => {
  // [id, Lagna, placements that form it, one change that breaks it]; signs count from Aries = 0
  const cases: [string, number, Partial<Place>, Partial<Place>][] = [
    ["chatussagara", 0, { Sun: [0, 5], Moon: [3, 5], Mars: [6, 5], Mercury: [9, 5] }, { Mercury: [10, 5], Moon: [4, 5] }],
    ["vasumathi", 0, { Mercury: [2, 5], Jupiter: [9, 5], Venus: [10, 5] }, { Venus: [11, 5] }],
    ["rajalakshana", 0, { Mercury: [0, 5], Jupiter: [3, 5], Venus: [6, 5], Moon: [9, 5] }, { Moon: [10, 5] }],
    ["parvata", 0, { Mercury: [0, 5], Jupiter: [3, 5], Venus: [6, 5], Sun: [1, 5], Mars: [2, 5], Saturn: [10, 5], Rahu: [2, 5] }, { Mars: [5, 5] }],
    ["kahala", 0, { Moon: [0, 5], Jupiter: [3, 5], Mars: [0, 5] }, { Jupiter: [4, 5] }],
    ["pushkala", 0, { Moon: [6, 5], Mars: [6, 6], Venus: [6, 7], Sun: [0, 5] }, { Mars: [5, 6] }],
    ["kusuma", 0, { Jupiter: [0, 5], Moon: [6, 5], Sun: [1, 5] }, { Sun: [2, 5] }],
    ["chapa", 0, { Mars: [9, 5], Moon: [9, 6], Saturn: [3, 5] }, { Mars: [8, 5] }],
    ["bheri", 0, { Mars: [0, 5], Venus: [3, 5], Jupiter: [3, 6] }, { Venus: [4, 5] }],
    ["indra", 0, { Sun: [10, 5], Saturn: [4, 5], Moon: [4, 6] }, { Moon: [5, 6] }],
    ["trilochana", 0, { Sun: [0, 5], Moon: [4, 5], Mars: [8, 5] }, { Mars: [7, 5] }],
    ["jaya", 0, { Mercury: [11, 5], Saturn: [6, 5] }, { Saturn: [7, 5] }],
    ["duryoga", 0, { Saturn: [5, 5] }, { Saturn: [6, 5] }],
    ["daridra", 0, { Saturn: [7, 5] }, { Saturn: [6, 5] }],
    ["sareera-soukhya", 0, { Mars: [0, 5], Jupiter: [3, 5], Venus: [6, 5] }, { Venus: [7, 5] }],
    ["dehapushti", 0, { Mars: [0, 5], Jupiter: [4, 5] }, { Mars: [1, 5] }],
    ["swaveeryaddhana", 0, { Venus: [11, 5] }, { Venus: [10, 5] }],
    ["bhratru-dhana", 0, { Mars: [2, 5], Venus: [2, 6], Jupiter: [10, 5] }, { Venus: [3, 6] }],
    ["matru-dhana", 0, { Venus: [2, 5], Moon: [8, 5] }, { Moon: [7, 5] }],
    ["kalatra-dhana", 3, { Moon: [3, 5], Sun: [8, 5], Saturn: [8, 6], Venus: [8, 7] }, { Venus: [9, 7] }],
    ["dhana-lagna", 4, { Sun: [4, 5], Mars: [10, 5], Jupiter: [8, 5] }, { Jupiter: [9, 5] }],
    ["mridanga", 0, { Mars: [0, 5], Sun: [0, 10], Moon: [3, 5] }, { Moon: [7, 5] }],
    ["amaranantha-dhana", 0, { Venus: [1, 5], Sun: [1, 6], Moon: [1, 7], Jupiter: [3, 5] }, { Moon: [2, 7] }],
    ["ayatna-dhana", 0, { Mars: [1, 5], Venus: [0, 5] }, { Venus: [2, 5] }],
    ["vagmi", 0, { Venus: [3, 5], Jupiter: [3, 6] }, { Jupiter: [2, 6] }],
  ]
  it.each(cases)("%s", (id, asc, on, off) => {
    expect(has(id, asc, on)).toBe(true)
    expect(has(id, asc, { ...on, ...off })).toBe(false)
  })
  it("Mahabhagya needs day birth and odd signs for a man, night and even signs for a woman", () => {
    const odd = { Sun: [8, 5], Moon: [4, 5] } as Partial<Place>
    expect(has("mahabhagya", 0, odd, { ascendant: 5, gender: "male" })).toBe(true)
    expect(has("mahabhagya", 0, odd, { ascendant: 5, gender: "female" })).toBe(false)
    expect(has("mahabhagya", 0, odd, { ascendant: 5 })).toBe(false)
    const even = { Sun: [3, 5], Moon: [5, 5] } as Partial<Place>
    expect(has("mahabhagya", 1, even, { ascendant: 35, gender: "female" })).toBe(true)
    expect(has("mahabhagya", 1, { ...even, Sun: [9, 5] }, { ascendant: 35, gender: "female" })).toBe(false)
  })
  it("Anthyavayasi Dhana and Brahma", () => {
    // Pisces Lagna: Jupiter (1st) and Mars (2nd) with Venus in Gemini would need Mercury in the Lagna, where it is debilitated: not strong.
    expect(has("anthyavayasi-dhana", 11, { Jupiter: [2, 5], Mars: [2, 6], Venus: [2, 7], Mercury: [11, 5] })).toBe(false)
    // Libra Lagna: Venus (1st) and Mars (2nd) with Jupiter in Taurus or Libra; in Libra, Venus itself is the strong host.
    expect(has("anthyavayasi-dhana", 6, { Venus: [6, 5], Mars: [6, 6], Jupiter: [6, 7] })).toBe(true)
    // Leo: 9th lord Mars, 11th lord Mercury, so Mercury stands from the Sun or from Venus.
    expect(has("brahma", 4, { Mars: [0, 5], Jupiter: [3, 5], Mercury: [6, 5], Venus: [6, 6] })).toBe(true)
    expect(has("brahma", 4, { Mars: [0, 5], Jupiter: [4, 5], Mercury: [6, 5], Venus: [6, 6] })).toBe(false)
  })
  it("Gauri, Bharathi and Mridanga follow the navamsa lord", () => {
    // Libra Lagna: the Moon rules the 10th. Aries 27° falls in the Sagittarius navamsa, whose lord is Jupiter.
    expect(has("gauri", 6, { Moon: [0, 27], Jupiter: [3, 5], Venus: [3, 6] })).toBe(true)
    expect(has("gauri", 6, { Moon: [0, 27], Jupiter: [3, 5], Venus: [4, 6] })).toBe(false)
    // Aries Lagna: Venus rules the 2nd; Taurus 11° falls in the Aries navamsa (Mars), exalted in Capricorn with the 9th lord Jupiter.
    expect(has("bharathi", 0, { Venus: [1, 11], Mars: [9, 5], Jupiter: [9, 6] })).toBe(true)
    expect(has("bharathi", 0, { Venus: [1, 11], Mars: [9, 5], Jupiter: [10, 6] })).toBe(false)
  })
  it("Malika names the house its row starts from", () => {
    const row = Object.fromEntries((["Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn"] as const).map((id, i) => [id, [(4 + i) % 12, 5]])) as Partial<Place>
    const y = detectBookYogas(0, positions({ ...BASE, ...row })).find((x) => x.id === "malika")!
    expect([y.present, y.evidence![0]]).toEqual([true, "The row starts from house 5"])
  })
})

describe("Nabhasa yogas", () => {
  it.each([
    [[0, 3], "nabhasa-gada"], [[0, 6], "nabhasa-sakata"], [[0, 4, 8], "nabhasa-sringhataka"], [[1, 5, 9], "nabhasa-hala"], [[0, 3, 6, 9], "nabhasa-kamala"],
    [[1, 4, 7, 10], "nabhasa-vapee"], [[0, 1, 2, 3], "nabhasa-yupa"], [[3, 4, 5, 6], "nabhasa-ishu"], [[6, 7, 8, 9], "nabhasa-sakti"], [[9, 10, 11, 0], "nabhasa-danda"],
    [[0, 1, 2, 3, 4, 5, 6], "nabhasa-nav"], [[3, 4, 5, 6, 7, 8, 9], "nabhasa-kuta"], [[6, 7, 8, 9, 10, 11, 0], "nabhasa-chhatra"], [[9, 10, 11, 0, 1, 2, 3], "nabhasa-chapa-nabhasa"],
    [[1, 2, 3, 4, 5, 6, 7], "nabhasa-ardha-chandra"], [[0, 2, 4, 6, 8, 10], "nabhasa-chakra"], [[1, 3, 5, 7, 9, 11], "nabhasa-samudra"],
  ])("houses %j form %s, and nothing else", (signs, id) => expect(shape(0, signs)).toEqual([id]))
  it("a shape beats Ashraya, Ashraya beats the count of signs, and one sign is always Gola", () => {
    expect(shape(1, [0, 3, 6, 9])).toEqual(["nabhasa-vapee"]) // movable signs, but the four apoklimas from Taurus
    expect(shape(1, [0, 3])).toEqual(["nabhasa-rajju"])
    expect(shape(1, [0])).toEqual(["nabhasa-gola"])
  })
})

it("saved charts without these yogas get them from their own positions", () => {
  const chart = bookChart("1894-02-25", "08:55", 18.53, 73.88)
  const old = { ...chart, yogas: chart.yogas.slice(0, 20) }
  expect(yogasOf(old).find((y) => y.id === "jaya")?.present).toBe(true)
  expect(yogasOf(chart)).toBe(chart.yogas)
})

it("every yoga links to an entry that exists in the library", () => {
  const chart = bookChart("1894-02-25", "08:55", 18.53, 73.88)
  expect(chart.yogas.filter((y) => !YOGA_LIBRARY[y.id!]).map((y) => y.id)).toEqual([])
  expect(Object.entries(YOGA_LIBRARY).filter(([, slug]) => !LIBRARY.bySlug.has(slug))).toEqual([])
})

it("a yoga of hardship is never listed ahead of a favourable one", () => {
  // Sun, Mars and Saturn in kendras, the benefics outside them: Sarpa.
  const found = leadingYogas(detectBookYogas(0, positions({ ...BASE, Sun: [0, 5], Mars: [3, 5], Saturn: [6, 5], Mercury: [1, 5], Jupiter: [4, 5], Venus: [2, 5], Moon: [7, 5] })))
  expect(found.at(-1)!.id).toBe("nabhasa-sarpa")
  expect(found.filter(isDifficult)).toHaveLength(1)
})
