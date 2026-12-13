/**
 * Offline birthplace search (server-only).
 * Data: GeoNames cities with population ≥ 1000 via the `all-the-cities` package
 * (CC BY 4.0, GeoNames). Time zones resolved from coordinates with tz-lookup.
 */
import tzLookup from "@photostructure/tz-lookup"
import { INDIA_ALIASES } from "./place-aliases"

export interface PlaceResult {
  id: number
  name: string
  region?: string
  country: string
  countryCode: string
  latitude: number
  longitude: number
  timezone: string
  population: number
  label: string
  /** Set when the search matched another name of this place, e.g. "Bombay" for Mumbai. */
  alias?: string
}

interface RawCity {
  cityId: number
  name: string
  altName: string
  country: string
  adminCode: string
  population: number
  loc: { coordinates: [number, number] }
}

interface IndexedCity {
  raw: RawCity
  key: string
  altKey: string
  aliases: { name: string; key: string }[]
}

const INDIA_STATES: Record<string, string> = {
  "01": "Andaman and Nicobar Islands",
  "02": "Andhra Pradesh",
  "03": "Assam",
  "05": "Chandigarh",
  "06": "Dadra and Nagar Haveli",
  "07": "Delhi",
  "09": "Gujarat",
  "10": "Haryana",
  "11": "Himachal Pradesh",
  "12": "Jammu and Kashmir",
  "13": "Kerala",
  "14": "Lakshadweep",
  "16": "Maharashtra",
  "17": "Manipur",
  "18": "Meghalaya",
  "19": "Karnataka",
  "20": "Nagaland",
  "21": "Odisha",
  "22": "Puducherry",
  "23": "Punjab",
  "24": "Rajasthan",
  "25": "Tamil Nadu",
  "26": "Tripura",
  "28": "West Bengal",
  "29": "Sikkim",
  "30": "Arunachal Pradesh",
  "31": "Mizoram",
  "32": "Daman and Diu",
  "33": "Goa",
  "34": "Bihar",
  "35": "Madhya Pradesh",
  "36": "Uttar Pradesh",
  "37": "Chhattisgarh",
  "38": "Jharkhand",
  "39": "Uttarakhand",
  "40": "Telangana",
  "41": "Ladakh",
}

let index: IndexedCity[] | null = null
let countryNames: Intl.DisplayNames | null = null

export function normalizePlaceQuery(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

function getIndex(): IndexedCity[] {
  if (!index) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const cities = require("all-the-cities") as RawCity[]
    index = cities
      .map((raw) => {
        const key = normalizePlaceQuery(raw.name)
        const aliases = raw.country === "IN" ? INDIA_ALIASES[`${key}|${raw.adminCode}`] : undefined
        return { raw, key, altKey: normalizePlaceQuery(raw.altName || ""), aliases: aliases?.map((name) => ({ name, key: normalizePlaceQuery(name) })) ?? [] }
      })
      .sort((a, b) => b.raw.population - a.raw.population)
  }
  return index
}

function countryName(code: string): string {
  try {
    countryNames ??= new Intl.DisplayNames(["en"], { type: "region" })
    return countryNames.of(code) ?? code
  } catch {
    return code
  }
}

function toResult(c: RawCity): PlaceResult {
  const [longitude, latitude] = c.loc.coordinates
  // US codes are the familiar state letters; without them, every "Delhi, United States" looks alike.
  const region = c.country === "IN" ? INDIA_STATES[c.adminCode] : c.country === "US" ? c.adminCode : undefined
  const country = countryName(c.country)
  let timezone = "UTC"
  try {
    timezone = tzLookup(latitude, longitude)
  } catch {
    /* ocean / invalid → UTC */
  }
  return {
    id: c.cityId,
    name: c.name,
    region,
    country,
    countryCode: c.country,
    latitude,
    longitude,
    timezone,
    population: c.population,
    label: [c.name, region, country].filter(Boolean).join(", "),
  }
}

/**
 * Search places by name. The query may include a trailing country or region
 * ("Pune, India"). Results favour exact matches, then prefix matches, then population.
 */
export function searchPlaces(query: string, limit = 8): PlaceResult[] {
  const [head, ...rest] = query.split(",")
  const q = normalizePlaceQuery(head ?? "")
  const qualifier = normalizePlaceQuery(rest.join(" "))
  if (q.length < 2) return []

  const exact: IndexedCity[] = []
  const prefix: IndexedCity[] = []
  const contains: IndexedCity[] = []
  for (const c of getIndex()) {
    if (c.key === q || c.altKey === q || c.aliases.some((a) => a.key === q)) exact.push(c)
    else if (c.key.startsWith(q) || c.altKey.startsWith(q) || c.aliases.some((a) => a.key.startsWith(q))) prefix.push(c)
    else if (q.length >= 4 && c.key.includes(q)) contains.push(c)
    if (exact.length >= 50 && prefix.length >= 50) break
  }
  let ranked = [...exact, ...prefix, ...contains]
  if (qualifier) {
    const filtered = ranked.filter((c) => {
      const r = toResult(c.raw)
      const hay = normalizePlaceQuery(`${r.region ?? ""} ${r.country} ${r.countryCode}`)
      return hay.includes(qualifier)
    })
    if (filtered.length) ranked = filtered
  }
  return ranked.slice(0, limit).map((c) => {
    const alias = c.key.startsWith(q) ? undefined : c.aliases.find((a) => a.key.startsWith(q))?.name
    return { ...toResult(c.raw), ...(alias && { alias }) }
  })
}
