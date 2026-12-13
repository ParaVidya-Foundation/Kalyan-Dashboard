import { describe, expect, it } from "vitest"
import type { AccountChart } from "../account/details"
import { computeBirthChart } from "../astro/chart"
import type { BirthInput } from "../astro/types"
import { importedValue, isUnedited, mergeKundlis, searchKundlis, sharedOptions } from "../saved-kundlis"
import type { SavedChart } from "../store"

const input = (name: string, date = "1990-06-15"): BirthInput => ({ name, gender: "female", date, time: "05:45", place: { name: "Jaipur, Rajasthan, India", latitude: 26.92, longitude: 75.82, timezone: "Asia/Kolkata" } })
const saved = (name: string, extra: Partial<SavedChart> = {}, ayanamsa: "lahiri" | "raman" = "lahiri"): SavedChart => ({ id: name, chart: computeBirthChart(input(name), { ayanamsa }), savedAt: "", tags: [], ...extra })
const account = (name: string, isSelf = false): AccountChart => ({ id: `acc-${name}`, input: input(name), options: {}, isSelf, summary: { lagna: "Gemini", moonSign: "Aquarius", sunSign: "Gemini", nakshatra: "Shatabhisha", pada: 3, engine: "1" }, savedAt: "" })

describe("saved kundlis for matching", () => {
  it("merges both lists without duplicates, the user's own first", () => {
    const all = mergeKundlis([saved("Meera"), saved("Asha")], [account("Asha"), account("Self", true)], "u1")
    expect(all.map((k) => k.input.name)).toEqual(["Self", "Meera", "Asha"])
    expect(all.find((k) => k.input.name === "Asha")!.facts).toMatchObject({ lagna: "Gemini", moonSign: "Aquarius" })
  })
  it("ties a kundli held only in the account to that account", () => {
    const all = mergeKundlis([saved("Meera"), saved("Opened", { accountId: "u1" })], [account("Self", true), account("Meera"), account("Opened")], "u1")
    const of = (n: string) => all.find((k) => k.input.name === n)!.accountId
    expect([of("Self"), of("Opened"), of("Meera")]).toEqual(["u1", "u1", null])
  })
  it("finds by name, place, date and Moon sign, ignoring accents and case", () => {
    const all = mergeKundlis([saved("Zoë Rao"), saved("Asha")], [], null)
    expect(searchKundlis(all, "zoe")).toHaveLength(1)
    expect(searchKundlis(all, "asha 15/06/1990")).toHaveLength(1)
    expect(searchKundlis(all, "JAIPUR aquarius")).toHaveLength(2)
    expect(searchKundlis(all, "nobody")).toHaveLength(0)
  })
  it("fills every birth detail, and notices edits", () => {
    const [k] = mergeKundlis([saved("Asha")], [], null)
    const v = importedValue(k, "male")
    expect(v).toEqual({ name: "Asha", date: "1990-06-15", time: "05:45", gender: "female", place: k.input.place })
    expect(importedValue({ ...k, input: { ...k.input, gender: "other" } }, "male").gender).toBe("male")
    expect(isUnedited({ ...v, name: "Asha V" }, k)).toBe(true)
    expect(isUnedited({ ...v, time: "05:46" }, k)).toBe(false)
    expect(isUnedited({ ...v, place: null }, k)).toBe(false)
  })
  it("uses saved settings only when both agree", () => {
    const [a] = mergeKundlis([saved("A", {}, "raman")], [], null)
    const [b] = mergeKundlis([saved("B", {}, "raman")], [], null)
    const [c] = mergeKundlis([saved("C")], [], null)
    expect(sharedOptions(a, b)).toEqual({ ayanamsa: "raman", nodeType: "mean" })
    expect(sharedOptions(a, c)).toBeUndefined()
    expect(sharedOptions(a, null)).toBeUndefined()
  })
})
