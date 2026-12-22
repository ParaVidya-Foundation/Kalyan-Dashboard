import { NextResponse, type NextRequest } from "next/server"
import { isOAuthProvider } from "@/lib/auth/oauth"
import { safeNextPath } from "@/lib/auth/redirect"
import { enabledProviders, oauthOrigin, rememberTrip } from "@/lib/server/oauth"
import { createRequestAuthClient } from "@/lib/server/supabase"

export const dynamic = "force-dynamic"

/**
 * "Continue with …": sends the visitor to the provider through Supabase Auth. A plain link, because the
 * site's security policy (form-action) stops forms from leading elsewhere. Sign-in uses PKCE: the
 * verifier waits in an httpOnly cookie, so a sign-in can only be finished by the browser that began it.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params
  const query = request.nextUrl.searchParams
  const host = request.headers.get("host")
  const origin = oauthOrigin(host)
  const go = (to: string | URL) => NextResponse.redirect(to, { status: 303, headers: { "Cache-Control": "private, no-store" } })

  if (!isOAuthProvider(provider)) return go(new URL("/login", origin))
  // Reached through another address of the site: start again at the real one, once.
  if (host !== new URL(origin).host && !query.has("moved")) {
    const url = new URL(`/auth/oauth/${provider}${request.nextUrl.search}`, origin)
    url.searchParams.set("moved", "1")
    return go(url)
  }

  const next = safeNextPath(query.get("next"))
  const popup = query.get("popup") === "1"
  const from = query.get("from") === "signup" ? "signup" : "login"
  const fail = (reason: string) => go(new URL(popup ? `/auth/done?error=${reason}` : `/${from}?error=${reason}&next=${encodeURIComponent(next)}`, origin))
  if (!(await enabledProviders()).includes(provider)) return fail("unavailable")

  const auth = await createRequestAuthClient()
  const { data, error } = await auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: `${origin}/auth/callback`,
      skipBrowserRedirect: true,
      // Lets people with several Google accounts choose one, also after signing out here.
      ...(provider === "google" && { queryParams: { prompt: "select_account" } }),
    },
  })
  if (error || !data.url) return fail("provider")
  await rememberTrip({ provider, next, popup, from })
  return go(data.url)
}
