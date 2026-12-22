import "server-only"
import { cookies, headers } from "next/headers"
import { createServerClient } from "@supabase/ssr"
import { clientIpFrom } from "@/lib/auth/client-ip"
import { createAuthClient } from "./auth-client"
import type { Database } from "./database.types"
import { getSupabaseEnv } from "./env"
import { SESSION_COOKIE_OPTIONS, withSessionPolicy } from "./session-cookies"

export { SESSION_COOKIE_OPTIONS, withSessionPolicy } from "./session-cookies"

/** Cookie access for the current request. Server Components can read but not write cookies. */
async function requestCookies() {
  const cookieStore = await cookies()
  return {
    getAll: () => cookieStore.getAll(),
    setAll(toSet: { name: string; value: string; options: Parameters<typeof withSessionPolicy>[0] }[]) {
      try {
        for (const { name, value, options } of toSet) cookieStore.set(name, value, withSessionPolicy(options))
      } catch {
        // Server Components cannot write cookies. The middleware refreshes the session on
        // every request, so a token refreshed here is written there instead.
      }
    },
  }
}

/**
 * User-scoped Supabase client for Server Components, Server Actions and Route Handlers.
 *
 * Queries run with the signed-in user's token, so Postgres Row-Level Security applies to
 * every one of them. Create a new client per request; never share one between requests.
 * To identify the user, call `supabase.auth.getUser()` (validated by the auth server) or
 * `getClaims()` (signature verified), never `getSession()` (unvalidated cookie contents).
 */
export async function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabaseEnv()
  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    cookies: await requestCookies(),
  })
}

/**
 * Auth-only client for the current request (sign-in, sign-up, sign-out, reset, verification),
 * with the visitor's IP forwarded for Supabase's per-IP rate limits. See ./auth-client.ts.
 */
export async function createRequestAuthClient() {
  const sent = await headers()
  return createAuthClient(await requestCookies(), clientIpFrom(sent), sent.get("user-agent"))
}
