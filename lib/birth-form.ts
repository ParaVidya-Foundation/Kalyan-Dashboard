import type { BirthInput, BirthPlace } from "@/lib/astro/types"
import { isValidTimeZone, parseIsoDate, parseTime } from "@/lib/astro/time"

/** State and checks shared by every form that asks for birth details. The API validates again. */
export type BirthFormValue = { name: string; date: string; time: string; gender: BirthInput["gender"]; place: BirthPlace | null }
export type BirthFormErrors = Partial<Record<"name" | "date" | "time" | "place", string>>
export type ManualPlace = { lat: string; lon: string; tz: string }

export const emptyBirth = (gender: BirthInput["gender"] = "male"): BirthFormValue => ({ name: "", date: "", time: "", gender, place: null })
export const EMPTY_MANUAL: ManualPlace = { lat: "", lon: "", tz: "" }

/** Same range as the API's schema. */
export const MIN_DATE = "1800-01-01"
export const MAX_DATE = "2200-12-31"

export function validateBirth(v: BirthFormValue): BirthFormErrors {
  const e: BirthFormErrors = {}
  if (!v.name.trim()) e.name = "Enter a full name."
  if (!v.date || !parseIsoDate(v.date)) e.date = "Enter the full date of birth."
  else if (v.date < MIN_DATE || v.date > MAX_DATE) e.date = "Enter a year from 1800 to 2200."
  if (!v.time || !parseTime(v.time)) e.time = "Enter the time of birth."
  if (!v.place) e.place = "Choose the birth place from the list."
  return e
}

/** Charts for future moments are allowed, but for a birth date it's usually a typing slip. */
export const isFutureDate = (date: string, now = new Date()) => !!date && date > new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10)

/** Coordinates typed by hand, for a place the search doesn't list. */
export function parseManualPlace(m: ManualPlace): { place: BirthPlace } | { error: string } | null {
  const [lat, lon, tz] = [m.lat.trim(), m.lon.trim(), m.tz.trim()]
  if (!lat && !lon && !tz) return null
  if (!lat || !lon || !tz) return { error: "Enter latitude, longitude and time zone together." }
  const [latitude, longitude] = [Number(lat), Number(lon)]
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return { error: "Latitude must be a number from -90 to 90." }
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return { error: "Longitude must be a number from -180 to 180." }
  if (!isValidTimeZone(tz)) return { error: "Enter a time zone such as Asia/Kolkata." }
  return { place: { name: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`, latitude, longitude, timezone: tz } }
}

export function toBirthInput(v: BirthFormValue, place: BirthPlace): BirthInput {
  return { name: v.name.trim(), gender: v.gender, date: v.date, time: v.time, place }
}

/** "28.0444° N, 76.1083° E" */
export const formatCoordinates = (p: Pick<BirthPlace, "latitude" | "longitude">) =>
  `${Math.abs(p.latitude).toFixed(2)}° ${p.latitude < 0 ? "S" : "N"}, ${Math.abs(p.longitude).toFixed(2)}° ${p.longitude < 0 ? "W" : "E"}`

/** A message worth showing for a failed calculation request. */
export function requestErrorMessage(e: unknown, fallback: string): string {
  // fetch() rejects with a TypeError when the server can't be reached.
  if (e instanceof TypeError) return "Couldn't reach the server. Check your connection and try again."
  return e instanceof Error && e.message ? e.message : fallback
}
