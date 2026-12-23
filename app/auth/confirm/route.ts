import { noteSecurity } from "@/lib/server/notices"
import { NextResponse, type NextRequest } from "next/server"
import type { EmailOtpType, Session } from "@supabase/supabase-js"
import { safeNextPath } from "@/lib/auth/redirect"
import { afterSignIn } from "@/lib/account/details"
import { isOnboarded } from "@/lib/server/accounts"
import { isSupabaseConfigured } from "@/lib/server/env"
import { reportNewAccount } from "@/lib/server/signup-event"
import { createRequestAuthClient } from "@/lib/server/supabase"

const OTP_TYPES: readonly EmailOtpType[] = ["signup", "email", "recovery", "email_change", "invite", "magiclink"]

/**
 * Landing page for links in auth emails (confirm signup, reset password, change email).
 *
 * Accepts both link formats:
 *  - `?token_hash=…&type=…` (custom email templates): verified with `verifyOtp`, works on any
 *    device or browser.
 *  - `?code=…` (Supabase's default templates, PKCE): exchanged with `exchangeCodeForSession`;
 *    only works in the browser that started the flow, which holds the code verifier cookie.
 * Either way the session is written to httpOnly cookies and the user is sent to `next`
 * (same-origin paths only). Failures go to /login with a generic error.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const next = safeNextPath(params.get("next"))
  // A change of email address starts and ends in the settings, where the person may well be signed in.
  const settings = next.startsWith("/settings") || params.get("type") === "email_change"
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), { status: 303 })
  // A link to choose a new password is opened on a page of its own, and used up only when the form is sent.
  const reset = params.get("type") === "recovery" || next.startsWith("/account/update-password")
  const resetPage = (token?: string) => {
    const response = go(token ? `/reset-password?token=${encodeURIComponent(token)}` : "/reset-password")
    response.headers.set("Referrer-Policy", "no-referrer")
    return response
  }
  const fail = (reason: string) => go(settings ? "/settings?email=failed" : `/login?error=${reason}`)

  if (!isSupabaseConfigured()) return fail("unavailable")
  if (reset && params.get("token_hash")) return resetPage(params.get("token_hash")!)
  // Supabase reports errors from its own verify endpoint in the query string.
  if (params.get("error") || params.get("error_code")) return reset ? resetPage() : fail("link")

  const auth = await createRequestAuthClient()
  const tokenHash = params.get("token_hash")
  const type = params.get("type") as EmailOtpType | null
  const code = params.get("code")

  // The first of the two links (old and new address): Supabase waits for the other one.
  if (settings && !tokenHash && !code && params.get("message")) return go("/settings?email=half")

  let session: Session | null = null
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { data, error } = await auth.verifyOtp({ type, token_hash: tokenHash })
    if (type === "email_change" && !error && !data.session) return go("/settings?email=half")
    session = data.session
  } else if (code) {
    session = (await auth.exchangeCodeForSession(code)).data.session
  }
  if (!session) return reset ? resetPage() : fail("link")

  if (type === "email_change") await noteSecurity("email")
  const onboarded = await isOnboarded(session)
  const response = go(settings ? "/settings?email=changed" : afterSignIn(next, onboarded))
  response.headers.set("Cache-Control", "private, no-store")
  // The default sign-up link carries no type, but it leads to the welcome steps the first time only.
  if (!settings && !reset && !onboarded) reportNewAccount(request, response, "email")
  return response
}
