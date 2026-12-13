import { describe, expect, it } from "vitest"
import { emptyBirth, formatCoordinates, isFutureDate, parseManualPlace, requestErrorMessage, toBirthInput, validateBirth } from "@/lib/birth-form"
import { birthInputSchema } from "@/lib/astro/schema"
import { searchPlaces } from "@/lib/places"

const place = { name: "Narnaul", latitude: 28.04, longitude: 76.11, timezone: "Asia/Kolkata" }
const full = { name: "  Asha ", date: "1990-06-15", time: "05:45", gender: "female" as const, place }

describe("birth form checks", () => {
  it("asks for every required answer", () => {
    expect(Object.keys(validateBirth(emptyBirth()))).toEqual(["name", "date", "time", "place"])
    expect(validateBirth({ ...full, name: "   " })).toHaveProperty("name")
    expect(validateBirth({ ...full, date: "1799-12-31" }).date).toMatch(/1800/)
  })
  it("accepts what the API accepts, with or without seconds", () => {
    for (const time of ["05:45", "05:45:30"]) {
      expect(validateBirth({ ...full, time })).toEqual({})
      expect(birthInputSchema.safeParse(toBirthInput({ ...full, time }, place)).success).toBe(true)
    }
    expect(toBirthInput(full, place).name).toBe("Asha")
  })
  it("reads coordinates typed by hand and explains mistakes", () => {
    expect(parseManualPlace({ lat: "", lon: "", tz: "" })).toBeNull()
    expect(parseManualPlace({ lat: "-33.87", lon: "151.21", tz: "Australia/Sydney" })).toEqual({ place: { name: "-33.8700, 151.2100", latitude: -33.87, longitude: 151.21, timezone: "Australia/Sydney" } })
    expect(parseManualPlace({ lat: "12", lon: "", tz: "" })).toHaveProperty("error")
    expect(parseManualPlace({ lat: "91", lon: "10", tz: "Asia/Kolkata" })).toEqual({ error: "Latitude must be a number from -90 to 90." })
    expect(parseManualPlace({ lat: "abc", lon: "10", tz: "Asia/Kolkata" })).toHaveProperty("error")
    expect(parseManualPlace({ lat: "12", lon: "10", tz: "Mars/Base" })).toEqual({ error: "Enter a time zone such as Asia/Kolkata." })
  })
  it("flags future dates and formats coordinates", () => {
    const now = new Date("2026-12-13T10:00:00Z")
    expect(isFutureDate("2027-01-01", now)).toBe(true)
    expect(isFutureDate("2026-12-13", now)).toBe(false)
    expect(formatCoordinates({ latitude: -33.868, longitude: -70.6 })).toBe("33.87° S, 70.60° W")
  })
  it("explains a lost connection in plain words", () => {
    expect(requestErrorMessage(new TypeError("Failed to fetch"), "x")).toMatch(/connection/)
    expect(requestErrorMessage(new Error("Too many requests"), "x")).toBe("Too many requests")
  })
})

describe("place search by everyday names", () => {
  it.each([
    ["bombay", "Mumbai"], ["bangalore", "Bengaluru"], ["calcutta", "Kolkata"], ["madras", "Chennai"], ["banaras", "Varanasi"], ["prayagraj", "Allahābād"],
    ["gurugram", "Gurgaon"], ["baroda", "Vadodara"], ["trivandrum", "Thiruvananthapuram"], ["vizag", "Visakhapatnam"], ["dehradun", "Dehra Dūn"], ["poona", "Pune"],
    ["simla", "Shimla"], ["kochi", "Cochin"], ["narnaul", "Nārnaul"], ["mumbai", "Mumbai"],
  ])("%s → %s", (query, name) => {
    expect(searchPlaces(query)[0]).toMatchObject({ name, countryCode: "IN" })
  })
  it("every alias points at a real city", async () => {
    const { INDIA_ALIASES } = await import("@/lib/place-aliases")
    for (const [key, names] of Object.entries(INDIA_ALIASES))
      for (const alias of names) expect(searchPlaces(alias).some((r) => r.countryCode === "IN" && r.alias === alias), `${key} ${alias}`).toBe(true)
  })
  it("says which name matched, only when it was another name", () => {
    expect(searchPlaces("bomb")[0].alias).toBe("Bombay")
    expect(searchPlaces("mumbai")[0].alias).toBeUndefined()
    expect(searchPlaces("calcutta, india")[0].name).toBe("Kolkata")
  })
})
