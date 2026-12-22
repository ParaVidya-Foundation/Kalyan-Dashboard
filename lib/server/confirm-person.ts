import "server-only"
import { headers } from "next/headers"
import type { User } from "@supabase/supabase-js"
import { clientIpFrom } from "@/lib/auth/client-ip"
import { MSG, messageForAuthError } from "@/lib/auth/messages"
import { signInMethodsOf, signedInJustNow } from "@/lib/auth/recent"
import type { FieldErrors } from "@/lib/auth/schemas"
import { createAuthClient, type AuthClient } from "./auth-client"
import { createRequestAuthClient } from "./supabase"

type Failed = { ok: false; message?: string; fieldErrors?: FieldErrors }

/**
 * Before a change that could cost somebody their account: check that it's them, not just their open browser.
 * With their password, or for an account without one, with a provider sign-in in this session a moment ago.
 */
export async function confirmPerson({ password, captchaToken }: { password?: string; captchaToken?: string }): Promise<{ ok: true; user: User; auth: AuthClient } | { ok: false; failed: Failed }> {
  const no = (failed: Omit<Failed, "ok">) => ({ ok: false as const, failed: { ok: false as const, ...failed } })
  const auth = await createRequestAuthClient()
  const { data } = await auth.getUser()
  const user = data.user
  if (!user?.email) return no({ message: MSG.sessionExpired })

  if (!signInMethodsOf(user.app_metadata).includes("email")) {
    const { data: token } = await auth.getClaims()
    return token?.claims.sub === user.id && signedInJustNow(token.claims.amr) ? { ok: true, user, auth } : no({ message: MSG.confirmFirst })
  }
  if (!password) return no({ fieldErrors: { password: "Enter your password." } })
  // A client that has no cookies, so this session is left untouched.
  const check = createAuthClient({ getAll: () => [], setAll: () => {} }, clientIpFrom(await headers()))
  const { data: verified, error } = await check.signInWithPassword({ email: user.email, password, options: { captchaToken } })
  // The check itself is a sign-in: end it, so it never shows as one more device.
  if (verified.session) await check.admin.signOut(verified.session.access_token, "local").catch(() => undefined)
  if (error && error.code !== "invalid_credentials") return no({ message: messageForAuthError(error) })
  if (error || verified.user?.id !== user.id) return no({ fieldErrors: { password: "That password is incorrect." } })
  return { ok: true, user, auth }
}
