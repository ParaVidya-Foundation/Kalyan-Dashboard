import "server-only"
import type { AccountChart, ProfileDetails } from "@/lib/account/details"
import { parsePreferences, type AccountUpdate, type Preferences } from "@/lib/account/preferences"
import { signInMethodsOf } from "@/lib/auth/recent"
import { createSupabaseServerClient } from "./supabase"
import { getSessionUser } from "./session"
import { getProfileDetails, listAccountCharts } from "./profile-data"
import type { Json } from "./database.types"

/** Everything the profile and settings pages show. Read as the user, so RLS applies. */
export type Account = {
  id: string
  email: string | null
  name: string | null
  username: string | null
  avatarUrl: string | null
  roles: string[]
  memberSince: string
  termsVersion: string | null
  termsAcceptedAt: string | null
  preferences: Preferences
  /** "email", "google", "facebook". Without "email" the account has no password to ask for. */
  signInMethods: string[]
  /** Null when they could not be read, so a failure is never shown as an empty profile. */
  details: ProfileDetails | null
  charts: AccountChart[] | null
}

/** The signed-in, active user's account, or null for guests. */
export async function getAccount(): Promise<Account | null> {
  const user = await getSessionUser()
  if (!user || user.status !== "active") return null
  const supabase = await createSupabaseServerClient()
  const [{ data }, details, charts, token] = await Promise.all([
    supabase.from("profiles").select("locale, timezone, preferences, terms_version, terms_accepted_at, created_at").eq("id", user.id).maybeSingle(),
    getProfileDetails().catch(() => null),
    listAccountCharts().catch(() => null),
    supabase.auth.getClaims(),
  ])
  if (!data) return null
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    username: user.username,
    avatarUrl: user.avatarUrl,
    roles: user.roles,
    memberSince: data.created_at,
    termsVersion: data.terms_version,
    termsAcceptedAt: data.terms_accepted_at,
    preferences: parsePreferences(data.preferences, data),
    signInMethods: signInMethodsOf(token.data?.claims?.app_metadata),
    details,
    charts,
  }
}

/** Save validated changes to the signed-in user's own row. Returns false if nothing was saved. */
export async function saveAccount(update: AccountUpdate): Promise<boolean> {
  const user = await getSessionUser()
  if (!user || user.status !== "active") return false
  const { name, locale, timezone, ...prefs } = update
  const supabase = await createSupabaseServerClient()

  let preferences: { [key: string]: Json | undefined } | undefined
  if (Object.keys(prefs).length) {
    const { data, error } = await supabase.from("profiles").select("preferences").eq("id", user.id).single()
    if (error) return false
    const current = data.preferences
    preferences = { ...(current && typeof current === "object" && !Array.isArray(current) ? current : {}), ...prefs }
  }
  const row = {
    ...(name !== undefined && { display_name: name }),
    ...(locale !== undefined && { locale }),
    ...(timezone !== undefined && { timezone }),
    ...(preferences && { preferences }),
  }
  if (!Object.keys(row).length) return true
  // `select` proves a row changed: RLS turns a forbidden update into "0 rows", not an error.
  const { data, error } = await supabase.from("profiles").update(row).eq("id", user.id).select("id")
  return !error && data.length === 1
}
