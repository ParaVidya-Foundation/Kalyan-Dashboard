import "server-only"
import type { NameParts } from "@/lib/names"
import type { UsernameAnswer } from "@/lib/usernames"
import { createSupabaseAdminClient } from "./admin"

/**
 * Is this username free, and which ones go with this name? The database decides (public.username_check). Only
 * the server may ask it, so asking can be limited. Null when it can't answer; the database checks again on saving.
 */
export async function checkUsername(username: string, name: NameParts, userId: string | null): Promise<UsernameAnswer | null> {
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("username_check", { p_username: username, p_first: name.first, p_middle: name.middle, p_last: name.last, p_user: userId })
    if (!error) return data
    console.error("[usernames] check unavailable", error.code)
  } catch (error) {
    console.error("[usernames] check unavailable", error instanceof Error ? error.name : "")
  }
  return null
}
