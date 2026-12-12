/**
 * Canonical site URL. Set NEXT_PUBLIC_SITE_URL in Vercel for your custom domain;
 * otherwise Vercel's production domain (exposed automatically) is used.
 */
function withProtocol(host: string): string {
  return host.startsWith("http") ? host : `https://${host}`
}

export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL
  if (explicit) return explicit.replace(/\/$/, "")
  const vercelProd = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL
  if (vercelProd) return withProtocol(vercelProd)
  const vercel = process.env.NEXT_PUBLIC_VERCEL_URL || process.env.VERCEL_URL
  if (vercel) return withProtocol(vercel)
  return "http://localhost:3000"
}

export const SITE_URL = getSiteUrl()

/** True only for the real production deployment (not Vercel previews or local dev). */
export const IS_PRODUCTION_DEPLOYMENT = process.env.VERCEL_ENV ? process.env.VERCEL_ENV === "production" : process.env.NODE_ENV === "production"
