/**
 * Open-redirect protection for `next` parameters (?next=/dashboard).
 *
 * Only same-origin relative paths are accepted. Anything else, including protocol-relative
 * URLs (`//evil.com`), backslash tricks (`/\evil.com`), absolute URLs, `javascript:` and
 * control characters, falls back to `fallback`. The result is always a path that starts with
 * a single `/`.
 */
export function safeNextPath(next: unknown, fallback = "/"): string {
  if (typeof next !== "string") return fallback
  const value = next.trim()
  if (!value.startsWith("/") || value.startsWith("//") || value.length > 2048) return fallback
  // Browsers treat backslashes as slashes, and control characters can split headers.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback
  // Same checks after percent-decoding, so encoded tricks (%0d%0a, %2F%2F, %5C) fail too.
  let decoded: string
  try {
    decoded = decodeURIComponent(value)
  } catch {
    return fallback
  }
  if (decoded.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(decoded)) return fallback
  try {
    const base = "http://kalyan.invalid"
    const url = new URL(value, base)
    if (url.origin !== base) return fallback
    const path = `${url.pathname}${url.search}${url.hash}`
    // Never bounce back into the auth flow itself (avoids loops after login).
    if (AUTH_ROUTES.some((route) => url.pathname === route || url.pathname.startsWith(`${route}/`))) return fallback
    return path
  } catch {
    return fallback
  }
}

/** Pages a signed-in user has no reason to visit; the middleware sends them home. */
export const AUTH_ROUTES = ["/login", "/signup", "/forgot-password", "/auth"] as const

/** Pages that need a signed-in user; the middleware sends guests to /login?next=… */
export const PROTECTED_ROUTES = ["/account", "/settings", "/welcome", "/admin", "/research/my", "/network", "/notifications", "/projects/new", "/projects/mine", "/blogs/write", "/blogs/new", "/blogs/edit"] as const

export function matchesRoute(pathname: string, routes: readonly string[]): boolean {
  return routes.some((route) => pathname === route || pathname.startsWith(`${route}/`))
}
