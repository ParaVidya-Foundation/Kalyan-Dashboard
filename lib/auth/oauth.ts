/** The accounts people can sign in with besides an e-mail address. A button shows once its provider is switched on in Supabase. */
export const OAUTH_PROVIDERS = ["google", "facebook"] as const
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number]
export const OAUTH_NAMES: Record<OAuthProvider, string> = { google: "Google", facebook: "Facebook" }
export const isOAuthProvider = (value: unknown): value is OAuthProvider => OAUTH_PROVIDERS.includes(value as OAuthProvider)

/** What went wrong, as it stands in ?error=…; the words are in messages.ts. */
export type OAuthFailure = "cancelled" | "email" | "account" | "busy" | "taken" | "provider"

/** Sort an error that Supabase Auth or the provider sent back with the visitor. */
export function oauthFailure(params: { get(name: string): string | null }): OAuthFailure {
  const [error, code, description] = ["error", "error_code", "error_description"].map((k) => (params.get(k) ?? "").toLowerCase())
  if (code === "user_banned") return "account"
  if (code === "identity_already_exists") return "taken"
  if (code === "provider_email_needs_verification" || code === "email_address_invalid" || /user email|email address/.test(description)) return "email"
  if (code === "over_request_rate_limit") return "busy"
  if (error === "access_denied" && (!code || code === "access_denied")) return "cancelled"
  return "provider"
}

/** Where a sign-in with a provider starts. `popup` ends on a page that closes itself. */
export const oauthHref = (provider: OAuthProvider, next: string, how: { popup?: boolean; from?: "signup" } = {}) =>
  `/auth/oauth/${provider}?next=${encodeURIComponent(next)}${how.popup ? "&popup=1" : ""}${how.from ? `&from=${how.from}` : ""}`

/** Tabs of this site tell each other how a sign-in in a window of its own ended. */
export const OAUTH_CHANNEL = "kalyan-oauth"
export type OAuthNews = { ok: true } | { ok: false; error: string }
