import "server-only"
import type { AccountStatus, AppRole } from "./database.types"
import { isSupabaseConfigured } from "./env"
import { createSupabaseServerClient } from "./supabase"

/** What the UI may know about the signed-in user. Never includes tokens. */
export type SessionUser = {
  id: string
  email: string | null
  name: string | null
  avatarUrl: string | null
  status: AccountStatus
  roles: AppRole[]
}

/**
 * The signed-in user for this request, or null for guests.
 *
 * Identity comes from `getClaims()`: the access token's signature is verified against the
 * project's public signing keys (ES256, cached), so no network round trip to Auth per request.
 * Profile and roles are read through RLS as the user themself.
 */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!isSupabaseConfigured()) return null
  const supabase = await createSupabaseServerClient()
  const { data, error } = await supabase.auth.getClaims()
  const claims = data?.claims
  if (error || !claims?.sub) return null

  const [profile, roles] = await Promise.all([
    supabase.from("profiles").select("display_name, avatar_url, status").eq("id", claims.sub).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", claims.sub),
  ])
  if (!profile.data) return null

  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name: profile.data.display_name,
    avatarUrl: profile.data.avatar_url,
    status: profile.data.status,
    roles: (roles.data ?? []).map((r) => r.role),
  }
}
