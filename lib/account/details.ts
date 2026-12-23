import { z } from "zod"
import { birthInputSchema, chartOptionsSchema } from "@/lib/astro/schema"

/**
 * Private profile details (table `profile_details`) and account charts (`birth_charts`).
 * Client-safe: shared by onboarding, the profile page and the server, which validates again.
 */
export const PERSONAS = { student: "Student", enthusiast: "Astrology enthusiast", professional: "Professional astrologer", other: "Something else" } as const
export const EXPERIENCE_LEVELS = { new: "New to astrology", learning: "Learning the basics", practising: "Reading charts", expert: "Experienced" } as const
export const INTERESTS = {
  self: "Self-understanding",
  relationships: "Relationships",
  career: "Career",
  wealth: "Wealth",
  health: "Wellbeing",
  education: "Education",
  timing: "Dashas and timing",
  transits: "Transits",
  yogas: "Yogas",
  muhurta: "Auspicious dates",
  spirituality: "Spirituality",
  learning: "Learning astrology",
} as const
export type Persona = keyof typeof PERSONAS
export type Experience = keyof typeof EXPERIENCE_LEVELS
export type Interest = keyof typeof INTERESTS

const keys = <T extends Record<string, string>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]]

/** Version of the terms line (TermsNote) shown where birth details are saved. Change it when the wording changes. */
export const BIRTH_CONSENT_VERSION = "2026-12-23"

/** Trim, and drop control and text-direction characters that could disguise what others see. */
export const cleanText = (s: string) => s.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim()

const phone = z
  .string()
  .transform((s) => s.replace(/[\s().-]/g, ""))
  .refine((s) => s === "" || /^\+?[0-9]{7,15}$/.test(s), "Enter a phone number with 7 to 15 digits, or leave it empty.")

export const detailsUpdateSchema = z
  .strictObject({
    persona: z.enum(keys(PERSONAS)).nullable(),
    profession: z.string().transform(cleanText).pipe(z.string().max(80, "Use at most 80 characters.")),
    phone,
    experience: z.enum(keys(EXPERIENCE_LEVELS)).nullable(),
    interests: z.array(z.enum(keys(INTERESTS))).max(12).transform((a) => Array.from(new Set(a))),
  })
  .partial()
export type DetailsUpdate = z.input<typeof detailsUpdateSchema>

/** A person's own birth details: a real date in living memory, not in the future (a day's slack for time zones). */
export const ownBirthSchema = birthInputSchema
  .refine((b) => Number(b.date.slice(0, 4)) >= 1900, { path: ["date"], message: "Enter a year from 1900 onwards." })
  .refine((b) => Date.parse(`${b.date}T00:00:00Z`) <= Date.now() + 86_400_000, { path: ["date"], message: "Your birth date can't be in the future." })

export const accountChartSchema = z.object({ input: birthInputSchema, options: chartOptionsSchema })
export type AccountChartInput = z.infer<typeof accountChartSchema>

/** The person's own folders for a kundli. */
export const MAX_TAGS = 10
export const cleanTags = (tags: readonly string[]) => Array.from(new Set(tags.map((t) => cleanText(t).slice(0, 40).trim()).filter(Boolean))).slice(0, MAX_TAGS)
const tagsSchema = z.array(z.string().max(200)).max(50).transform(cleanTags)
/** What Kundli Cloud saves: a new kundli, or a change to one. */
export const cloudSaveSchema = accountChartSchema.extend({ tags: tagsSchema.optional() })
export const cloudChangeSchema = z.object({ chart: accountChartSchema.optional(), tags: tagsSchema.optional() }).refine((c) => c.chart || c.tags)

export type ChartSummary = { lagna: string; moonSign: string; sunSign: string; nakshatra: string; pada: number; engine: string }
export type AccountChart = AccountChartInput & { id: string; isSelf: boolean; summary: ChartSummary | null; savedAt: string; tags?: string[] }

export type ProfileDetails = {
  persona: Persona | null
  profession: string
  phone: string
  experience: Experience | null
  interests: Interest[]
  birthConsentAt: string | null
  onboardedAt: string | null
}
export const EMPTY_DETAILS: ProfileDetails = { persona: null, profession: "", phone: "", experience: null, interests: [], birthConsentAt: null, onboardedAt: null }

export type CompletionItem = { key: "name" | "photo" | "persona" | "birth" | "experience" | "interests" | "bio"; label: string; done: boolean }

/** What makes a profile complete. Phone is left out: it is optional and never needed. */
export function profileCompletion(p: { name: string | null; avatarUrl: string | null; bio: string; details: ProfileDetails; hasBirth: boolean }): { percent: number; items: CompletionItem[] } {
  const items: CompletionItem[] = [
    { key: "name", label: "Add your name", done: !!p.name },
    { key: "birth", label: "Add your birth details", done: p.hasBirth },
    { key: "persona", label: "Say what brings you here", done: !!p.details.persona },
    { key: "experience", label: "Set your experience level", done: !!p.details.experience },
    { key: "interests", label: "Choose your interests", done: p.details.interests.length > 0 },
    { key: "photo", label: "Add a photo", done: !!p.avatarUrl },
    { key: "bio", label: "Write a short bio", done: !!p.bio },
  ]
  return { percent: Math.round((items.filter((i) => i.done).length / items.length) * 100), items }
}

/** Where to go after signing in: new users see the welcome steps once, then land where they were heading. */
export function afterSignIn(next: string, onboarded: boolean): string {
  if (onboarded || next.startsWith("/account") || next.startsWith("/welcome")) return next
  return next === "/" ? "/welcome" : `/welcome?next=${encodeURIComponent(next)}`
}
