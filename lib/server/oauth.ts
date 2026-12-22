import "server-only"
import { cookies } from "next/headers"
import type { Session } from "@supabase/supabase-js"
import { isOAuthProvider, OAUTH_PROVIDERS, type OAuthProvider } from "@/lib/auth/oauth"
import { safeNextPath } from "@/lib/auth/redirect"
import { TERMS_VERSION } from "@/lib/auth/schemas"
import { SITE_URL } from "@/lib/site"
import { createSupabaseAdminClient } from "./admin"
import { getSupabaseEnv, isSupabaseConfigured } from "./env"
import { SESSION_COOKIE_OPTIONS } from "./session-cookies"

let known: { providers: OAuthProvider[]; until: number } | null = null

/**
 * The providers switched on in Supabase, asked from its public settings and kept for a minute. So a
 * button appears when a provider is set up there, and never leads to one that isn't. None if it can't be read.
 */
export async function enabledProviders(): Promise<OAuthProvider[]> {
  if (!isSupabaseConfigured()) return []
  if (known && known.until > Date.now()) return known.providers
  const { url, publishableKey } = getSupabaseEnv()
  try {
    const reply = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: publishableKey }, cache: "no-store", signal: AbortSignal.timeout(3000) })
    if (!reply.ok) return []
    const { external } = (await reply.json()) as { external?: Record<string, boolean> }
    const providers = OAUTH_PROVIDERS.filter((p) => external?.[p] === true)
    known = { providers, until: Date.now() + 60_000 }
    return providers
  } catch {
    return []
  }
}

/**
 * The address this visit belongs to. The cookie that finishes the sign-in stays on the host that set it, so
 * the way out and the way back must use the same one: the site's own address, or this computer in development.
 */
export function oauthOrigin(host: string | null): string {
  return host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? `http://${host}` : SITE_URL
}

/** What to remember while the visitor is away at the provider. Holds nothing secret. */
export type OAuthTrip = { provider: OAuthProvider; next: string; popup: boolean; from: "login" | "signup"; /** Joins the account that is signed in, from the settings. */ link?: boolean }
const TRIP = "kalyan-oauth"

export async function rememberTrip(trip: OAuthTrip) {
  ;(await cookies()).set(TRIP, JSON.stringify(trip), { ...SESSION_COOKIE_OPTIONS, maxAge: 15 * 60 })
}

/** Reads the cookie once. It comes from the browser, so everything in it is checked again. */
export async function endTrip(): Promise<OAuthTrip | null> {
  const jar = await cookies()
  const kept = jar.getAll().find((c) => c.name === TRIP)?.value
  if (!kept) return null
  jar.set(TRIP, "", { ...SESSION_COOKIE_OPTIONS, maxAge: 0 })
  try {
    const { provider, next, popup, from, link } = JSON.parse(kept) as Partial<OAuthTrip>
    return isOAuthProvider(provider) ? { provider, next: safeNextPath(next), popup: popup === true, from: from === "signup" ? "signup" : "login", ...(link === true && { link }) } : null
  } catch {
    return null
  }
}

/**
 * Bring the account's profile up to date after a sign-in with a provider. The database makes the profile
 * itself (handle_new_user); this fills in what is still empty and never replaces what somebody chose.
 * The terms are recorded because the buttons say that continuing accepts them.
 */
export async function completeProfile({ user }: Session): Promise<void> {
  const db = createSupabaseAdminClient().from("profiles")
  const { data: profile, error } = await db.select("display_name, avatar_url, terms_accepted_at").eq("id", user.id).maybeSingle()
  if (error || !profile) return void console.error("[oauth] profile unavailable", error?.code)

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>
  const text = (...keys: string[]) => keys.map((k) => meta[k]).find((v): v is string => typeof v === "string" && !!v.trim())?.trim()
  const name = text("full_name", "name")?.slice(0, 80)
  const picture = text("avatar_url", "picture")
  // This column only ever holds a provider's picture (own photos are files), and those addresses expire.
  const newPicture = picture && /^https:\/\//.test(picture) && picture.length <= 2048 && picture !== profile.avatar_url
  const update = {
    ...(!profile.display_name && name && { display_name: name }),
    ...(newPicture && { avatar_url: picture }),
    ...(!profile.terms_accepted_at && { terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() }),
  }
  if (!Object.keys(update).length) return
  const saved = await createSupabaseAdminClient().from("profiles").update(update).eq("id", user.id)
  if (saved.error) console.error("[oauth] profile not updated", saved.error.code)
}
