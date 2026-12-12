import "server-only"
import { createClient } from "@supabase/supabase-js"
import { createSupabaseAdminClient } from "./admin"
import type { AccountStatus, Database } from "./database.types"
import { getSupabaseEnv } from "./env"

/**
 * Account status for a user id that the caller has ALREADY authenticated (e.g. the user returned
 * by a successful sign-in). Uses the privileged client because it runs while the new session
 * cookies are still being written. Returns null if there is no profile.
 */
export async function getAccountStatus(userId: string): Promise<AccountStatus | null> {
  const { data } = await createSupabaseAdminClient().from("profiles").select("status").eq("id", userId).maybeSingle()
  return data?.status ?? null
}

/**
 * Has the user who just signed in finished (or skipped) the welcome steps? Asked with their own
 * new access token, because the secret key deliberately has no access to the private tables.
 * If it can't be read, answer yes: never hold someone up over it.
 */
export async function isOnboarded(session: { access_token: string; user: { id: string } } | null): Promise<boolean> {
  if (!session) return true
  const { url, publishableKey } = getSupabaseEnv()
  const db = createClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${session.access_token}` } },
  })
  const { data, error } = await db.from("profile_details").select("onboarded_at").eq("user_id", session.user.id).maybeSingle()
  if (error) console.error("onboarding status unavailable", error.code)
  return !!error || !!data?.onboarded_at
}

/**
 * Permanently delete an account the caller has ALREADY re-authenticated with its password.
 * Deleting the auth user cascades to the profile and roles and ends every session.
 */
export async function deleteAuthUser(userId: string): Promise<boolean> {
  const { error } = await createSupabaseAdminClient().auth.admin.deleteUser(userId)
  return !error
}
