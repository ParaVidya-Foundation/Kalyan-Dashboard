import { NextResponse, type NextRequest } from "next/server"
import { clientIpFrom } from "@/lib/auth/client-ip"
import { AUTH_ROUTES, PROTECTED_ROUTES, matchesRoute } from "@/lib/auth/redirect"
import { createAuthClient } from "@/lib/server/auth-client"
import { isSupabaseConfigured } from "@/lib/server/env"
import { hasSessionCookie } from "@/lib/server/session-cookies"

/**
 * 1. Redirect plain-HTTP requests to HTTPS behind proxies that don't enforce it
 *    (Vercel always serves HTTPS, so this is a no-op there).
 * 2. Keep the Supabase session fresh: refresh an expired access token and write the rotated
 *    cookies, so login persists across reloads, navigation and browser restarts.
 * 3. Gate pages: guests are sent from /account/* to /login; signed-in users skip /login etc.
 *
 * Guests without a session cookie take a fast path with no Supabase call at all.
 */
export async function middleware(request: NextRequest) {
  if (process.env.NODE_ENV === "production" && !process.env.VERCEL) {
    const host = request.headers.get("host") || ""
    const proto = request.headers.get("x-forwarded-proto")
    const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1")
    if (!isLocal && proto && proto !== "https") {
      const url = request.nextUrl.clone()
      url.protocol = "https:"
      return NextResponse.redirect(url, 308)
    }
  }

  const { pathname, search } = request.nextUrl
  // Supabase sends a sign-in it can no longer place (an expired one, say) to the front page: explain it.
  if (pathname === "/" && request.nextUrl.searchParams.has("error_code")) {
    return NextResponse.redirect(new URL(`/auth/callback${search}`, request.url), 303)
  }
  const isProtected = matchesRoute(pathname, PROTECTED_ROUTES)
  const hasCookie = hasSessionCookie(request.cookies.getAll().map((c) => c.name))

  if (!hasCookie || !isSupabaseConfigured()) {
    if (isProtected) return toLogin(request, pathname + search)
    return NextResponse.next()
  }

  let response = NextResponse.next({ request })
  const auth = createAuthClient(
    {
      getAll: () => request.cookies.getAll(),
      setAll(cookies) {
        // Mirror refreshed cookies onto the request (for Server Components in this request)
        // and onto the response (for the browser).
        for (const { name, value } of cookies) request.cookies.set(name, value)
        response = NextResponse.next({ request })
        for (const { name, value, options } of cookies) response.cookies.set(name, value, options)
      },
    },
    clientIpFrom(request.headers),
    request.headers.get("user-agent"),
  )

  // getClaims() verifies the access token locally (ES256 public keys) and refreshes it when
  // it has expired. Do not put code between client creation and this call.
  const { data } = await auth.getClaims()
  const signedIn = Boolean(data?.claims?.sub)

  if (isProtected && !signedIn) return withCookies(toLogin(request, pathname + search), response)
  if (signedIn && matchesRoute(pathname, AUTH_ROUTES) && !pathname.startsWith("/auth/")) {
    return withCookies(NextResponse.redirect(new URL("/", request.url), 303), response)
  }
  return response
}

function toLogin(request: NextRequest, next: string) {
  const url = new URL("/login", request.url)
  url.searchParams.set("next", next)
  return NextResponse.redirect(url, 303)
}

/** Carry any refreshed session cookies over to a redirect response. */
function withCookies(target: NextResponse, source: NextResponse) {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie)
  return target
}

export const config = {
  // Skip static assets and image optimisation so they are served without invoking middleware.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?|css|js)$).*)"],
}
