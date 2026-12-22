import { z } from "zod"
import { DEFAULT_CHART_OPTIONS } from "@/lib/astro/options"
import { isValidTimeZone } from "@/lib/astro/time"
import { LOCALES } from "@/lib/i18n/config"
import { cleanText } from "./details"

/**
 * User preferences, stored in `profiles.preferences` (jsonb) plus the `locale` and `timezone`
 * columns. Client-safe: shared by the settings forms, the chart components and the server.
 */
export const AYANAMSA_OPTIONS = { lahiri: "Lahiri (Chitrapaksha)", raman: "B.V. Raman", krishnamurti: "Krishnamurti (KP)", fagan_bradley: "Fagan/Bradley" } as const
export const NODE_OPTIONS = { mean: "Mean node", true: "True node" } as const
export const DASHA_YEAR_IDS = ["julian", "sidereal", "tropical", "savana"] as const
/** "auto" follows the interface language: South Indian for Telugu and Tamil, North Indian for the others. */
export const CHART_STYLES = { auto: "Match the language", north: "North Indian", south: "South Indian" } as const
/** Planet names drawn inside charts while the interface is in English; other languages use their own. */
export const CHART_LANGUAGES = { en: "English (Su, Mo, Ma)", hi: "हिंदी (सूर्य, चंद्र, मंगल)" } as const

/** How the whole site looks to one person. */
export const TEXT_SIZES = { normal: "Standard", large: "Large", larger: "Extra large" } as const
export const MOTION = { auto: "Same as this device", reduced: "Reduced" } as const

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]
const ayanamsa = z.enum(keys(AYANAMSA_OPTIONS))
const nodeType = z.enum(keys(NODE_OPTIONS))
const dashaYear = z.enum(DASHA_YEAR_IDS)
const chartStyle = z.enum(keys(CHART_STYLES))
const language = z.enum(LOCALES).nullable()
const locale = z.enum(keys(CHART_LANGUAGES))
const textSize = z.enum(keys(TEXT_SIZES))
const motion = z.enum(keys(MOTION))

/** Stored shape. Every field falls back on its own, so one bad value never loses the rest. */
const storedSchema = z.object({
  location: z.string().catch(""),
  bio: z.string().catch(""),
  chartStyle: chartStyle.catch("auto"),
  /** Interface language; null until the user picks one (English is shown). */
  language: language.catch(null),
  ayanamsa: ayanamsa.catch(DEFAULT_CHART_OPTIONS.ayanamsa),
  nodeType: nodeType.catch(DEFAULT_CHART_OPTIONS.nodeType),
  dashaYear: dashaYear.catch(DEFAULT_CHART_OPTIONS.dashaYear),
  textSize: textSize.catch("normal"),
  motion: motion.catch("auto"),
  emailRituals: z.boolean().catch(false),
  emailTests: z.boolean().catch(false),
  emailStore: z.boolean().catch(false),
})

export type StoredPreferences = z.infer<typeof storedSchema>
export type Preferences = StoredPreferences & { locale: z.infer<typeof locale>; timezone: string }

export function parsePreferences(raw: unknown, columns: { locale?: string | null; timezone?: string | null } = {}): Preferences {
  const stored = storedSchema.parse(raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {})
  return {
    ...stored,
    locale: locale.catch("en").parse(columns.locale),
    timezone: columns.timezone && isValidTimeZone(columns.timezone) ? columns.timezone : "Asia/Kolkata",
  }
}

export const DEFAULT_PREFERENCES: Preferences = parsePreferences({})

/** What a user may change about themself. Unknown keys (status, roles, …) are rejected. */
export const accountUpdateSchema = z
  .strictObject({
    name: z.string().transform(cleanText).pipe(z.string().min(1, "Enter your name.").max(80, "Use at most 80 characters.")),
    location: z.string().transform(cleanText).pipe(z.string().max(120, "Use at most 120 characters.")),
    bio: z.string().transform(cleanText).pipe(z.string().max(500, "Use at most 500 characters.")),
    locale,
    timezone: z.string().max(64).refine(isValidTimeZone, "Choose a time zone from the list."),
    chartStyle,
    language,
    ayanamsa,
    nodeType,
    dashaYear,
    textSize,
    motion,
    emailRituals: z.boolean(),
    emailTests: z.boolean(),
    emailStore: z.boolean(),
  })
  .partial()

export type AccountUpdate = z.infer<typeof accountUpdateSchema>
