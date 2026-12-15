import { describe, expect, it } from "vitest"
import { findSignIngresses, nextSignIngress, siderealLongitude } from "../ephemeris"
import { searchPlaces } from "../../places"
import { DEFAULT_PREFERENCES } from "../../account/default-preferences"
import { parsePreferences } from "../../account/preferences"

const D = (s: string) => new Date(`${s}T00:00:00Z`)

describe("shared sky scans", () => {
  it("gives the same instants whatever range is asked for", () => {
    const wide = findSignIngresses("Mars", D("2024-01-01"), D("2028-01-01"), "lahiri")
    const narrow = findSignIngresses("Mars", D("2025-03-17"), D("2026-09-02"), "lahiri")
    expect(narrow.length).toBeGreaterThan(5)
    expect(narrow).toEqual(wide.filter((e) => e.at > D("2025-03-17") && e.at <= D("2026-09-02")))
  })

  it("leaves out a change exactly at the start and keeps one exactly at the end", () => {
    const [first, second] = findSignIngresses("Sun", D("2026-01-01"), D("2026-04-01"), "lahiri")
    expect(findSignIngresses("Sun", first.at, second.at, "lahiri")).toEqual([second])
    expect(nextSignIngress("Sun", first.at, D("2026-04-01"), "lahiri")).toEqual(second)
  })

  it("keeps ayanamsas and node types apart", () => {
    const at = (ayanamsa: "lahiri" | "raman", node: "mean" | "true") => nextSignIngress("Rahu", D("2026-01-01"), D("2028-06-01"), ayanamsa, node)!.at.getTime()
    expect(new Set([at("lahiri", "mean"), at("raman", "mean"), at("lahiri", "true")]).size).toBe(3)
  })

  it("can't be changed through a returned date", () => {
    const a = nextSignIngress("Jupiter", D("2026-01-01"), D("2028-01-01"), "lahiri")!
    const expected = a.at.getTime()
    a.at.setTime(0)
    expect(nextSignIngress("Jupiter", D("2026-01-01"), D("2028-01-01"), "lahiri")!.at.getTime()).toBe(expected)
  })

  it("lands on the sign boundary, and finds nothing in a range without a change", () => {
    const e = nextSignIngress("Saturn", D("2026-01-01"), D("2030-01-01"), "lahiri")!
    const lon = siderealLongitude(e.at, "Saturn", "lahiri") % 30
    expect(Math.min(lon, 30 - lon)).toBeLessThan(1e-6)
    expect(nextSignIngress("Saturn", D("2026-01-01"), D("2026-01-20"), "lahiri")).toBeNull()
  })
})

describe("birthplace search", () => {
  const first = (q: string) => searchPlaces(q, 8)[0]
  it.each([
    ["Pune", "Pune, Maharashtra, India"],
    ["São Paulo", "São Paulo, Brazil"],
    ["pune, india", "Pune, Maharashtra, India"],
  ])("%s", (q, label) => expect(first(q).label).toBe(label))

  it("finds old names, qualifiers and text inside a name", () => {
    expect(first("bombay").name).toBe("Mumbai")
    expect(first("delhi, united states").countryCode).toBe("US")
    expect(searchPlaces("nagar", 8).length).toBe(8)
    expect(searchPlaces("bhubanes", 8)[0].name).toBe("Bhubaneshwar")
    expect(searchPlaces("ubaneshwar", 8).map((p) => p.name)).toContain("Bhubaneshwar")
    expect(searchPlaces("xqzzq", 8)).toEqual([])
  })
})

it("the written-out default preferences match the parsed ones", () => {
  expect(DEFAULT_PREFERENCES).toEqual(parsePreferences({}))
})
