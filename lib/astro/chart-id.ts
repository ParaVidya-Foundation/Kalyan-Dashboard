/**
 * Content-based identity of a chart calculation, for caching.
 *
 * The key covers exactly what determines the calculated values: the birth instant
 * inputs, the place coordinates and time zone, the resolved options and the engine
 * version. It deliberately leaves out presentation fields (`name`, `gender`,
 * `place.name`, `place.country`) and `meta.generatedAt`, so two people born at the same
 * moment and place share one calculation; a cache must re-attach the caller's `input`.
 *
 * Client-safe: no server-only imports.
 */
import { resolveChartOptions } from "./options"
import type { BirthInput, ChartOptions } from "./types"
import { ENGINE_VERSION } from "./version"

/** Canonical, human-readable key. Equal inputs always give equal keys. */
export function canonicalChartKey(input: BirthInput, options: ChartOptions = {}): string {
  const o = resolveChartOptions(options)
  return JSON.stringify([
    ENGINE_VERSION,
    input.date.trim(),
    normaliseTime(input.time),
    input.place.latitude,
    input.place.longitude,
    input.place.timezone,
    input.utcOffsetMinutes ?? null,
    o.ayanamsa,
    o.nodeType,
    o.sunrise,
    o.dashaYear,
  ])
}

/** Short stable id (106-bit, hex) of {@link canonicalChartKey}. Not a security hash. */
export function chartId(input: BirthInput, options: ChartOptions = {}): string {
  const key = canonicalChartKey(input, options)
  return hash53(key, 0x9e3779b9).toString(16).padStart(14, "0") + hash53(key, 0x85ebca6b).toString(16).padStart(14, "0")
}

/** "9:5" → "09:05:00"; leaves anything unparseable as typed so it still hashes. */
function normaliseTime(time: string): string {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim())
  if (!m) return time.trim()
  return `${m[1].padStart(2, "0")}:${m[2]}:${m[3] ?? "00"}`
}

/** cyrb53 string hash (public domain), 53 bits. */
function hash53(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}
