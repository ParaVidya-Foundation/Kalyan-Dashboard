import "server-only"
import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { BIRTH_CONSENT_VERSION, EXPERIENCE_LEVELS, INTERESTS, PERSONAS, type AccountChart, type AccountChartInput, type ChartSummary, type Interest, type ProfileDetails, detailsUpdateSchema, ownBirthSchema } from "@/lib/account/details"
import type { BirthChart, ChartOptions } from "@/lib/astro/types"
import type { z } from "zod"
import type { Database } from "./database.types"
import { getSessionUser } from "./session"
import { createSupabaseServerClient } from "./supabase"

/**
 * Private profile details, account charts and the profile photo. Everything here runs with the
 * signed-in user's own token, so Row-Level Security limits it to their rows and files.
 * Birth details, phone numbers and file paths are never logged.
 */
const BUCKET = "avatars"
type DetailsRow = Database["public"]["Tables"]["profile_details"]
export type ChartRow = Database["public"]["Tables"]["birth_charts"]["Row"]

/** The active user and a client acting as them, or null for guests and suspended accounts. */
async function asUser() {
  const user = await getSessionUser()
  if (!user || user.status !== "active") return null
  return { user, db: await createSupabaseServerClient() }
}

const pick = <T extends object>(options: T, value: string | null) => (value !== null && value in options ? (value as keyof T & string) : null)

export async function getProfileDetails(): Promise<ProfileDetails | null> {
  const ctx = await asUser()
  if (!ctx) return null
  const { data, error } = await ctx.db.from("profile_details").select("persona, profession, phone, experience, interests, birth_consent_at, onboarded_at").eq("user_id", ctx.user.id).maybeSingle()
  if (error) throw new Error("Profile details are unavailable")
  return {
    persona: pick(PERSONAS, data?.persona ?? null),
    profession: data?.profession ?? "",
    phone: data?.phone ?? "",
    experience: pick(EXPERIENCE_LEVELS, data?.experience ?? null),
    interests: (data?.interests ?? []).filter((i): i is Interest => i in INTERESTS),
    birthConsentAt: data?.birth_consent_at ?? null,
    onboardedAt: data?.onboarded_at ?? null,
  }
}

async function upsertDetails(row: Omit<DetailsRow["Insert"], "user_id">): Promise<boolean> {
  const ctx = await asUser()
  if (!ctx) return false
  const { error } = await ctx.db.from("profile_details").upsert({ ...row, user_id: ctx.user.id })
  return !error
}

export function saveDetails({ profession, phone, ...rest }: z.output<typeof detailsUpdateSchema>): Promise<boolean> {
  return upsertDetails({ ...rest, ...(profession !== undefined && { profession: profession || null }), ...(phone !== undefined && { phone: phone || null }) })
}

export const markOnboarded = () => upsertDetails({ onboarded_at: new Date().toISOString() })
export const recordBirthConsent = () => upsertDetails({ birth_consent_version: BIRTH_CONSENT_VERSION })

// ---------------------------------------------------------------- charts
function summaryOf(chart: BirthChart): ChartSummary {
  const moon = chart.planets.find((p) => p.id === "Moon")!
  const sun = chart.planets.find((p) => p.id === "Sun")!
  return { lagna: chart.ascendant.signName, moonSign: moon.signName, sunSign: sun.signName, nakshatra: moon.nakshatra, pada: moon.pada, engine: chart.meta.engine }
}

export function toChart(r: ChartRow): AccountChart {
  return {
    id: r.id,
    isSelf: r.is_self,
    savedAt: r.updated_at,
    // Absent until migration 20270103100000 is applied.
    ...(r.tags && { tags: r.tags }),
    summary: r.summary && typeof r.summary === "object" && "lagna" in r.summary ? (r.summary as ChartSummary) : null,
    input: {
      name: r.name,
      gender: r.gender,
      date: r.birth_date,
      time: r.birth_time,
      place: { name: r.place_name, latitude: r.latitude, longitude: r.longitude, timezone: r.timezone, ...(r.country && { country: r.country }) },
      ...(r.utc_offset_minutes !== null && { utcOffsetMinutes: r.utc_offset_minutes }),
    },
    options: { ayanamsa: r.ayanamsa, nodeType: r.node_type, dashaYear: r.dasha_year, ...(r.sunrise && { sunrise: r.sunrise }) } as ChartOptions,
  }
}

const toRow = ({ input, options }: AccountChartInput, chart: BirthChart) => ({
  name: input.name,
  gender: input.gender,
  birth_date: input.date,
  // Stored as HH:mm(:ss) with a two-digit hour, which the column requires.
  birth_time: input.time.trim().padStart(input.time.trim().split(":").length === 3 ? 8 : 5, "0"),
  place_name: input.place.name,
  latitude: input.place.latitude,
  longitude: input.place.longitude,
  timezone: input.place.timezone,
  country: input.place.country ?? null,
  utc_offset_minutes: input.utcOffsetMinutes ?? null,
  ayanamsa: chart.meta.ayanamsa,
  node_type: chart.meta.nodeType,
  dasha_year: chart.meta.dashaYear ?? "julian",
  sunrise: options?.sunrise ?? null,
  summary: summaryOf(chart),
})

/** The user's own chart first, then the most recently saved. Null for guests. */
export async function listAccountCharts(): Promise<AccountChart[] | null> {
  const ctx = await asUser()
  if (!ctx) return null
  const { data, error } = await ctx.db.from("birth_charts").select("*").eq("user_id", ctx.user.id).order("is_self", { ascending: false }).order("updated_at", { ascending: false })
  if (error) throw new Error("Saved charts are unavailable")
  return data.map(toChart)
}

export type SaveChartResult = "saved" | "exists" | "limit" | "failed"

/** Save someone's chart, or (`isSelf`) create or replace the user's own. Consent must be on record: RLS checks it. */
export async function saveAccountChart(item: AccountChartInput, chart: BirthChart, isSelf: boolean): Promise<SaveChartResult> {
  const ctx = await asUser()
  if (!ctx) return "failed"
  const row = toRow(item, chart)
  const table = () => ctx.db.from("birth_charts")
  if (isSelf) {
    const { data, error } = await table().update(row).eq("user_id", ctx.user.id).eq("is_self", true).select("id")
    if (error) return "failed"
    if (data.length) return "saved"
  }
  const { error } = await table().insert({ ...row, user_id: ctx.user.id, is_self: isSelf })
  if (!error) return "saved"
  if (error.code === "54000") return "limit"
  return error.code === "23505" ? (isSelf ? "failed" : "exists") : "failed"
}

/**
 * Kundli Cloud: keep a kundli, or bring the one already there to the top of the list. Consent is recorded first
 * (the form says so above its button); RLS refuses the row without it.
 */
export async function keepChart(item: AccountChartInput, chart: BirthChart, tags?: string[]): Promise<AccountChart | "limit" | "failed"> {
  const ctx = await asUser()
  if (!ctx || !(await recordBirthConsent())) return "failed"
  const row = toRow(item, chart)
  const table = () => ctx.db.from("birth_charts")
  const known = async () => {
    const { data } = await table().select("*").eq("user_id", ctx.user.id).eq("birth_date", row.birth_date).eq("birth_time", row.birth_time)
    return data?.find((r) => r.name.toLowerCase() === row.name.toLowerCase() && r.latitude === row.latitude && r.longitude === row.longitude && r.ayanamsa === row.ayanamsa && r.node_type === row.node_type && r.dasha_year === row.dasha_year)
  }
  const touch = async (id: string) => {
    const { data } = await table().update({ summary: row.summary, ...(tags?.length && { tags }) }).eq("id", id).eq("user_id", ctx.user.id).select("*").maybeSingle()
    return data ? toChart(data) : "failed"
  }
  const here = await known()
  if (here) return touch(here.id)
  const { data, error } = await table().insert({ ...row, user_id: ctx.user.id, is_self: false, ...(tags?.length && { tags }) }).select("*").maybeSingle()
  if (data) return toChart(data)
  if (error?.code === "54000") return "limit"
  // The same kundli arrived from another tab or device in between.
  const other = error?.code === "23505" ? await known() : undefined
  return other ? touch(other.id) : "failed"
}

/** Change a kept kundli in place, so every device sees the change instead of a second copy. */
export async function changeChart(id: string, change: { item: AccountChartInput; chart: BirthChart } | null, tags?: string[]): Promise<AccountChart | "missing" | "duplicate" | "own-date" | "failed"> {
  const ctx = await asUser()
  if (!ctx) return "failed"
  const table = () => ctx.db.from("birth_charts")
  if (change) {
    const { data } = await table().select("is_self").eq("id", id).eq("user_id", ctx.user.id).maybeSingle()
    if (!data) return "missing"
    if (data.is_self && !ownBirthSchema.safeParse(change.item.input).success) return "own-date"
  }
  const { data, error } = await table().update({ ...(change && toRow(change.item, change.chart)), ...(tags && { tags }) }).eq("id", id).eq("user_id", ctx.user.id).select("*").maybeSingle()
  if (error) return error.code === "23505" ? "duplicate" : "failed"
  return data ? toChart(data) : "missing"
}

export async function deleteAccountChart(id: string): Promise<boolean> {
  const ctx = await asUser()
  if (!ctx) return false
  const { data, error } = await ctx.db.from("birth_charts").delete().eq("id", id).eq("user_id", ctx.user.id).select("id")
  return !error && data.length === 1
}

/** Withdraw consent: remove every stored chart, then the consent record. */
export async function deleteBirthData(): Promise<boolean> {
  const ctx = await asUser()
  if (!ctx) return false
  const { error } = await ctx.db.from("birth_charts").delete().eq("user_id", ctx.user.id)
  return !error && upsertDetails({ birth_consent_version: null })
}

// ---------------------------------------------------------------- photo
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024

/**
 * Decode and re-encode an upload as a WebP of this size (512×512 for a photo), or null if it isn't a real JPEG, PNG or WebP.
 * Only pixels survive: camera and location metadata and anything hidden in the file are dropped.
 */
export async function normalisePhoto(bytes: Uint8Array, width = 512, height = 512): Promise<Buffer | null> {
  try {
    const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: "error" })
    const { format } = await image.metadata()
    if (format !== "jpeg" && format !== "png" && format !== "webp") return null
    return await image.rotate().resize(width, height, { fit: "cover" }).flatten({ background: "#ffffff" }).webp({ quality: 85 }).toBuffer()
  } catch {
    return null
  }
}

async function photoPath(ctx: NonNullable<Awaited<ReturnType<typeof asUser>>>): Promise<string | null> {
  const { data } = await ctx.db.from("profile_details").select("avatar_path").eq("user_id", ctx.user.id).maybeSingle()
  return data?.avatar_path ?? null
}

/** Store a photo already passed through `normalisePhoto`, then remove the one it replaces. */
export async function savePhoto(webp: Buffer): Promise<boolean> {
  const ctx = await asUser()
  if (!ctx) return false
  const previous = await photoPath(ctx)
  const path = `${ctx.user.id}/${randomUUID()}.webp`
  const files = ctx.db.storage.from(BUCKET)
  if ((await files.upload(path, webp, { contentType: "image/webp" })).error) return false
  if (!(await upsertDetails({ avatar_path: path }))) {
    await files.remove([path])
    return false
  }
  if (previous) await files.remove([previous])
  return true
}

export async function readPhoto(): Promise<Blob | null> {
  const ctx = await asUser()
  const path = ctx && (await photoPath(ctx))
  if (!ctx || !path) return null
  return (await ctx.db.storage.from(BUCKET).download(path)).data
}

/** Delete every photo file the user has, and the reference to it. Also used before account deletion. */
export async function deletePhotos(): Promise<boolean> {
  const ctx = await asUser()
  if (!ctx) return false
  const files = ctx.db.storage.from(BUCKET)
  const { data, error } = await files.list(ctx.user.id, { limit: 1000 })
  if (error) return false
  // Folders, such as the cover images of the professional profile, have no id.
  const photos = data.filter((f) => f.id !== null)
  if (photos.length && (await files.remove(photos.map((f) => `${ctx.user.id}/${f.name}`))).error) return false
  return upsertDetails({ avatar_path: null })
}
