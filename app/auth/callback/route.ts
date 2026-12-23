import { NextResponse, type NextRequest } from "next/server"
import { afterSignIn } from "@/lib/account/details"
import { oauthFailure } from "@/lib/auth/oauth"
import { getAccountStatus, isOnboarded } from "@/lib/server/accounts"
import { isSupabaseConfigured } from "@/lib/server/env"
import { completeProfile, endTrip, oauthOrigin } from "@/lib/server/oauth"
import { reportNewAccount } from "@/lib/server/signup-event"
import { createRequestAuthClient } from "@/lib/server/supabase"

export const dynamic = "force-dynamic"

/**
 * Where people come back from Google or Facebook, signed in, cancelled or with an error. New accounts,
 * and an identity joining the account with the same confirmed e-mail address, are Supabase Auth's work.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const origin = oauthOrigin(request.headers.get("host"))
  const trip = await endTrip()
  const next = trip?.next ?? "/"
  const go = (path: string) => NextResponse.redirect(new URL(path, origin), { status: 303, headers: { "Cache-Control": "private, no-store" } })
  const fail = (reason: string) => go(trip?.link ? `/settings/connections?error=${reason}` : trip?.popup ? `/auth/done?error=${reason}` : `/${trip?.from ?? "login"}?error=${reason}&next=${encodeURIComponent(next)}`)

  if (!isSupabaseConfigured()) return fail("unavailable")
  if (params.get("error") || params.get("error_code")) {
    const reason = oauthFailure(params)
    if (reason === "provider") console.error("[oauth] refused", trip?.provider, params.get("error"), params.get("error_code"))
    return fail(reason)
  }

  const code = params.get("code")
  if (!code) return fail("expired")
  const auth = await createRequestAuthClient()
  const { data, error } = await auth.exchangeCodeForSession(code)
  if (error || !data.session) {
    console.error("[oauth] code not exchanged", trip?.provider, error?.code)
    return fail(error?.code === "user_banned" ? "account" : error?.status === 429 ? "busy" : "expired")
  }

  // As with a password: suspended accounts, and those about to be deleted, may not start a session.
  if ((await getAccountStatus(data.session.user.id)) !== "active") {
    await auth.signOut({ scope: "local" })
    return fail("account")
  }
  if (trip?.link) return go(`/settings/connections?connected=${trip.provider}`)
  await completeProfile(data.session)
  const response = go(trip?.popup ? "/auth/done" : afterSignIn(next, await isOnboarded(data.session)))
  // Supabase makes the account during this very sign-in when it is a new one.
  if (Date.now() - Date.parse(data.session.user.created_at) < 120_000) reportNewAccount(request, response, trip?.provider ?? "provider")
  return response
}
