/**
 * Library slugs for the engine's own names, without loading the library's text, so any page can
 * point a sign, graha or nakshatra at its entry cheaply.
 */
import { NAKSHATRAS, SIGNS, type PlanetId } from "@/lib/astro/constants"

export const PLANET_SLUG: Record<PlanetId, string> = {
  Sun: "surya", Moon: "chandra", Mars: "mangala", Mercury: "budha", Jupiter: "guru", Venus: "shukra", Saturn: "shani", Rahu: "rahu", Ketu: "ketu",
}
export const signSlugAt = (i: number) => SIGNS[i].sanskrit.toLowerCase()
export const nakshatraSlug = (name: string) => name.toLowerCase().replace(/\s+/g, "-")

const SIGN_BY_NAME = new Map(SIGNS.flatMap((s, i) => [[s.name.toLowerCase(), signSlugAt(i)], [s.sanskrit.toLowerCase(), signSlugAt(i)]]))
const NAK_NAMES = new Set(NAKSHATRAS.map((n) => nakshatraSlug(n.name)))

/** The entry for an engine name: "Leo", "Simha", "Mars", "Rohini". Undefined when there is none. */
export function slugForName(name: string): string | undefined {
  const k = name.trim()
  if (k in PLANET_SLUG) return PLANET_SLUG[k as PlanetId]
  return SIGN_BY_NAME.get(k.toLowerCase()) ?? (NAK_NAMES.has(nakshatraSlug(k)) ? nakshatraSlug(k) : undefined)
}
