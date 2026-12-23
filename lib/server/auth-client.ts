import "server-only"
import { createServerClient, type CookieOptions } from "@supabase/ssr"
import type { Database } from "./database.types"
import { getSupabaseEnv } from "./env"
import { SESSION_COOKIE_OPTIONS, withSessionPolicy } from "./session-cookies"

export type CookieAdapter = {
  getAll(): { name: string; value: string }[]
  setAll(cookies: { name: string; value: string; options: CookieOptions }[]): void
}

/**
 * Supabase AUTH-ONLY client: sign-up, sign-in, sign-out, password reset, email verification and
 * session refresh. It returns `client.auth` alone, so it can never be used to query tables.
 *
 * Why a separate client: Supabase Auth rate-limits per IP address. Every request reaches Auth
 * from our server, so without forwarding all visitors would share one server IP and one limit.
 * With "IP address forwarding" enabled in the project, Auth trusts `Sb-Forwarded-For`, but only
 * on requests made with a SECRET key. Using the secret key here is safe because:
 *  - only `.auth` is exposed (no `.from()` / `.rpc()`), so RLS can never be bypassed through it;
 *  - auth endpoints act on the session in the cookies or the credentials given, not on the key.
 * Without a secret key (e.g. local dev) it falls back to the publishable key, unforwarded.
 */
export function createAuthClient(cookies: CookieAdapter, clientIp: string | null, userAgent?: string | null) {
  const { url, publishableKey, secretKey } = getSupabaseEnv()
  // Supabase notes the browser with each session, which is how people recognise their devices in the settings.
  // The name in front is needed: Supabase refuses a secret key in any request whose User-Agent starts like a browser's.
  const browser = userAgent && `Kalyan ${userAgent.replace(/[^\x20-\x7e]/g, "")}`.slice(0, 300)
  const headers = { ...(secretKey && clientIp && { "sb-forwarded-for": clientIp }), ...(browser && { "User-Agent": browser }) }

  const client = createServerClient<Database>(url, secretKey ?? publishableKey, {
    cookieOptions: SESSION_COOKIE_OPTIONS,
    global: { headers },
    cookies: {
      getAll: () => cookies.getAll(),
      setAll: (toSet) => cookies.setAll(toSet.map((c) => ({ ...c, options: withSessionPolicy(c.options) }))),
    },
  })
  return client.auth
}

export type AuthClient = ReturnType<typeof createAuthClient>
