import "server-only"
import { cache } from "react"
import { parsePreferences, type Preferences } from "@/lib/account/preferences"
import type { AccountStatus, AppRole } from "./database.types"
import { isSupabaseConfigured } from "./env"
import { createSupabaseServerClient } from "./supabase"

/** What the UI may know about the signed-in user. Never includes tokens. */
export type SessionUser = {
  id: string
  email: string | null
  name: string | null
  /** The address of their profile. Null while the database has no usernames yet. */
  username: string | null
  avatarUrl: string | null
  status: AccountStatus
  roles: AppRole[]
  preferences: Preferences
  /** False until the welcome steps are finished or skipped. */
  onboarded: boolean
}

/**
 * The signed-in user for this request, or null for guests.
 *
 * Identity comes from `getClaims()`: the access token's signature is verified against the
 * project's public signing keys (ES256, cached), so no network round trip to Auth per request.
 * Profile and roles are read through RLS as the user themself. Asked once per page, however many parts need it.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured()) return null
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims?.sub) return null

  const [profile, roles, details, username] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_url, status, locale, timezone, preferences").eq("id", claims.sub).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", claims.sub),
    supabase.from("profile_details").select("avatar_path, onboarded_at").eq("user_id", claims.sub).maybeSingle(),
    // On its own: before the migration this one fails, and only this one.
    supabase.from("profiles").select("username").eq("id", claims.sub).maybeSingle(),
  ])
  if (!profile.data) return null
  // An uploaded photo is served by our own route; the file name only busts the browser cache.
  const photo = details.data?.avatar_path?.split("/")[1]?.replace(".webp", "")

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: profile.data.display_name,
    username: username.data?.username ?? null,
    avatarUrl: photo ? `/api/account/photo?v=${photo}` : profile.data.avatar_url,
    status: profile.data.status,
    roles: (roles.data ?? []).map((r) => r.role),
    preferences: parsePreferences(profile.data.preferences, profile.data),
    onboarded: !!details.error || !!details.data?.onboarded_at,
  }
})
