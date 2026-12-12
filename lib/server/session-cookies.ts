import type { CookieOptions } from "@supabase/ssr"

/**
 * Session cookie policy. The session is only ever handled on the server (there is no browser
 * Supabase client), so the cookies can be httpOnly: page JavaScript, and therefore XSS,
 * can never read the access or refresh token. SameSite=Lax blocks cross-site POSTs (CSRF)
 * while still allowing the OAuth redirect back to the site.
 */
export const SESSION_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
}

/** Apply the session cookie policy on top of the options Supabase supplies (expiry, name). */
export function withSessionPolicy(options: CookieOptions | undefined): CookieOptions {
  return { ...options, ...SESSION_COOKIE_OPTIONS }
}

/** Supabase session cookies are named `sb-<project-ref>-auth-token` (possibly chunked: `.0`, `.1`). */
export function hasSessionCookie(names: Iterable<string>): boolean {
  for (const name of names) if (name.startsWith("sb-") && name.includes("-auth-token")) return true
  return false
}
