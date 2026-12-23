import { isProfilePath } from "@/lib/usernames"

/**
 * Measuring visits, only after consent (docs/integrations.md). Every id comes from the environment; a service
 * without one isn't loaded and isn't mentioned. Never pass names, birth details, results or search words to `track`.
 */
const id = (value: string | undefined, shape: RegExp) => (value && shape.test(value.trim()) ? value.trim() : "")
export const GA_ID = id(process.env.NEXT_PUBLIC_GA_ID, /^G-[A-Z0-9]+$/)
export const GTM_ID = id(process.env.NEXT_PUBLIC_GTM_ID, /^GTM-[A-Z0-9]+$/)
export const PIXEL_ID = id(process.env.NEXT_PUBLIC_META_PIXEL_ID, /^\d{8,20}$/)
export const MEASURES = { analytics: !!(GA_ID || GTM_ID), marketing: !!PIXEL_ID }

export type Consent = { analytics: boolean; marketing: boolean }
export const CONSENT_COOKIE = "kalyan-consent"
export const EVENT_COOKIE = "kalyan-signup"

/** "1.<analytics>.<marketing>"; null: not asked yet, which means no. */
export function parseConsent(value: string | undefined | null): Consent | null {
  const m = /^1\.([01])\.([01])$/.exec(value ?? "")
  return m && { analytics: m[1] === "1", marketing: m[2] === "1" }
}
export const consentValue = (c: Consent) => `1.${+c.analytics}.${+c.marketing}`

/** Pages about one person, or holding a secret link. Nothing is measured there. */
const PRIVATE = ["/account", "/admin", "/api", "/auth", "/birth-time-rectification", "/Cart", "/dashboard", "/KundliCloud", "/network", "/notifications", "/paper-view", "/profile", "/projects/new", "/projects/mine", "/reset-password", "/research/my", "/SavedPaper", "/settings", "/welcome", "/blogs/write", "/blogs/new", "/blogs/edit"]
export const isPublic = (path: string) => !PRIVATE.some((p) => path === p || path.startsWith(`${p}/`))
const CAMPAIGN = /^(utm_[a-z_]+|gclid|gbraid|wbraid|fbclid)$/

/**
 * The address as it may be reported: null for private pages, one shared address for all profiles, and only
 * campaign words from the query. `plain` tells whether the real address holds nothing more than that.
 */
export function reportable(href: string): { url: string; plain: boolean } | null {
  const at = new URL(href)
  if (!isPublic(at.pathname)) return null
  const profile = isProfilePath(at.pathname) || isProfilePath(at.pathname.replace(/\/network$/, ""))
  const all = [...at.searchParams]
  const kept = all.filter(([k]) => CAMPAIGN.test(k))
  const query = new URLSearchParams(kept).toString()
  return { url: `${at.origin}${profile ? "/member-profile" : at.pathname}${query && `?${query}`}`, plain: !profile && kept.length === all.length }
}

export const cookie = (name: string) => document.cookie.split("; ").find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1)
export const setCookie = (name: string, value: string, seconds: number) => {
  document.cookie = `${name}=${value}; Path=/; Max-Age=${seconds}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`
}
/** Removes what Google and Meta kept in this browser, on whichever level of the domain they put it. */
export function forget() {
  const names = document.cookie.split("; ").map((c) => c.split("=")[0]).filter((n) => /^(_ga|_gid|_gcl|_fbp|_fbc)/.test(n))
  const parts = location.hostname.split(".")
  const domains = ["", ...parts.map((_, i) => `; Domain=.${parts.slice(i).join(".")}`)]
  for (const n of names) for (const d of domains) document.cookie = `${n}=; Path=/; Max-Age=0${d}`
}
