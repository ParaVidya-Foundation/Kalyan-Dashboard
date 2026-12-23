import { describe, expect, it } from "vitest"
import { DEFAULT_PREFERENCES, accountUpdateSchema, parsePreferences } from "../preferences"
import { formatBirthDate, formatBirthTime, formatDay } from "@/lib/format-birth"

describe("preferences", () => {
  it("falls back per field, so one bad value keeps the rest", () => {
    expect(parsePreferences({ ayanamsa: "nope", chartStyle: "south", bio: 5 }, { locale: "xx", timezone: "Mars/Base" })).toEqual({ ...DEFAULT_PREFERENCES, chartStyle: "south" })
    for (const raw of [null, [], "x", 3]) expect(parsePreferences(raw)).toEqual(DEFAULT_PREFERENCES)
  })
  it("rejects fields a user may not change, and bad values", () => {
    for (const bad of [{ status: "active" }, { roles: ["admin"] }, { name: " " }, { name: "Asha" }, { name: "Kalyan Support" }, { name: `Asha ${"xy".repeat(40)}` }, { timezone: "Nowhere" }, { chartStyle: "east" }, { bio: "x".repeat(501) }]) {
      expect(accountUpdateSchema.safeParse(bad).success).toBe(false)
    }
    expect(accountUpdateSchema.parse({ name: " Asha  Example " })).toEqual({ name: "Asha Example" })
  })
})

describe("birth detail formatting", () => {
  it("dates and times", () => {
    expect(formatBirthDate("2004-06-08")).toBe("08/06/2004")
    expect([formatBirthTime("05:45"), formatBirthTime("00:05:30"), formatBirthTime("12:00"), formatBirthTime("23:10")]).toEqual(["05:45 AM", "12:05 AM", "12:00 PM", "11:10 PM"])
    expect(formatDay("2026-12-12T20:00:00Z", "Asia/Kolkata")).toBe("13 Dec 2026")
  })
})
