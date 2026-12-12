import "server-only"
import { createClient } from "@supabase/supabase-js"
import type { Database } from "./database.types"
import { getSupabaseEnv, getSupabaseSecretKey } from "./env"

/**
 * PRIVILEGED Supabase client. It uses the secret (service-role) key, which BYPASSES
 * Row-Level Security and can manage any user through the Auth admin API.
 *
 * Use it only for operations that cannot run as the signed-in user: admin actions taken after
 * a server-side permission check, scheduled account deletion, and bootstrap scripts.
 * ESLint allows importing this module only from lib/server/**, app/admin/**, app/api/admin/**
 * and scripts/**; `server-only` makes any import from a Client Component a build error.
 *
 * It holds no session: no cookies are read or written, and tokens are never persisted or refreshed.
 */
export function createSupabaseAdminClient() {
  const { url } = getSupabaseEnv()
  return createClient<Database>(url, getSupabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}
