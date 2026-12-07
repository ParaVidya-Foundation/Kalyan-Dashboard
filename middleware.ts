import { NextResponse, type NextRequest } from "next/server"

/**
 * Redirect plain-HTTP requests to HTTPS when running behind a proxy that does not
 * already enforce it (Vercel always serves HTTPS, so this is a no-op there).
 */
export function middleware(request: NextRequest) {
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
  return NextResponse.next()
}

export const config = {
  // Skip static assets and image optimisation so they are served without invoking middleware.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?|css|js)$).*)"],
}
