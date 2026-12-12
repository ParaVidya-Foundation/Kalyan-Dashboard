import "server-only"
import { createSupabaseAdminClient } from "./admin"
import type { AccountStatus } from "./database.types"

/**
 * Account status for a user id that the caller has ALREADY authenticated (e.g. the user returned
 * by a successful sign-in). Uses the privileged client because it runs while the new session
 * cookies are still being written. Returns null if there is no profile.
 */
export async function getAccountStatus(userId: string): Promise<AccountStatus | null> {
  const { data } = await createSupabaseAdminClient().from("profiles").select("status").eq("id", userId).maybeSingle()
  return data?.status ?? null
}
