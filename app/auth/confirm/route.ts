import { NextResponse, type NextRequest } from "next/server"
import type { EmailOtpType, Session } from "@supabase/supabase-js"
import { safeNextPath } from "@/lib/auth/redirect"
import { afterSignIn } from "@/lib/account/details"
import { isOnboarded } from "@/lib/server/accounts"
import { isSupabaseConfigured } from "@/lib/server/env"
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
  const fail = (reason: string) => NextResponse.redirect(new URL(`/login?error=${reason}`, request.url), { status: 303 })

  if (!isSupabaseConfigured()) return fail("unavailable")
  // Supabase reports errors from its own verify endpoint in the query string.
  if (params.get("error") || params.get("error_code")) return fail("link")

  const auth = await createRequestAuthClient()
  const tokenHash = params.get("token_hash")
  const type = params.get("type") as EmailOtpType | null
  const code = params.get("code")

  let session: Session | null = null
  if (tokenHash && type && OTP_TYPES.includes(type)) {
    session = (await auth.verifyOtp({ type, token_hash: tokenHash })).data.session
  } else if (code) {
    session = (await auth.exchangeCodeForSession(code)).data.session
  }
  if (!session) return fail("link")

  const response = NextResponse.redirect(new URL(afterSignIn(next, await isOnboarded(session)), request.url), { status: 303 })
  response.headers.set("Cache-Control", "private, no-store")
  return response
}
