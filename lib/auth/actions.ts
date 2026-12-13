"use server"

import { redirect } from "next/navigation"
import type { Session } from "@supabase/supabase-js"
import { SITE_URL } from "@/lib/site"
import { isSupabaseConfigured } from "@/lib/server/env"
import { afterSignIn } from "@/lib/account/details"
import { getAccountStatus, isOnboarded } from "@/lib/server/accounts"
import { createRequestAuthClient } from "@/lib/server/supabase"
import { MSG, messageForAuthError } from "./messages"
import { safeNextPath } from "./redirect"
import {
  TERMS_VERSION,
  emailOnlySchema,
  fieldErrorsOf,
  formToObject,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
  type FieldErrors,
} from "./schemas"

/**
 * Server Actions for email/password auth. Next.js checks the Origin header on every Server
 * Action (CSRF protection); inputs are re-validated here whatever the browser sent.
 *
 * Actions that start or change a session finish with a server-side `redirect()`: Next refreshes
 * the router whenever an action sets cookies, which would reset the form's state before the
 * client could navigate. The AuthProvider re-reads the session when the user leaves an auth page.
 */
export type AuthFormState = {
  ok: boolean
  message?: string
  fieldErrors?: FieldErrors
  redirectTo?: string
  /** Shown when sign-in failed only because the email isn't confirmed yet. */
  canResend?: boolean
  /** The session started, for forms that stay on their page instead of redirecting. */
  signedIn?: boolean
}

const confirmUrl = (next: string) => `${SITE_URL}/auth/confirm?next=${encodeURIComponent(next)}`

function notConfigured(): AuthFormState | null {
  return isSupabaseConfigured() ? null : { ok: false, message: MSG.notConfigured }
}

export async function signUpAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const blocked = notConfigured()
  if (blocked) return blocked
  const parsed = signUpSchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }
  const { name, email, password, captchaToken } = parsed.data
  const next = safeNextPath(form.get("next"))

  const auth = await createRequestAuthClient()
  const { data, error } = await auth.signUp({
    email,
    password,
    options: {
      data: { full_name: name, terms_version: TERMS_VERSION },
      emailRedirectTo: confirmUrl(next),
      captchaToken,
    },
  })
  if (error) {
    // Password problems are about the input, not the account, so they are safe to show.
    if (error.code === "weak_password") return { ok: false, fieldErrors: { password: MSG.weakPassword } }
    return { ok: false, message: messageForAuthError(error) }
  }
  // Same answer whether or not the email was already registered (no account enumeration).
  return { ok: true, message: MSG.checkInbox, signedIn: !!data.session }
}

async function startSession(form: FormData): Promise<{ failed: AuthFormState } | { session: Session }> {
  const blocked = notConfigured()
  if (blocked) return { failed: blocked }
  const parsed = signInSchema.safeParse(formToObject(form))
  if (!parsed.success) return { failed: { ok: false, fieldErrors: fieldErrorsOf(parsed.error) } }
  const { email, password, captchaToken } = parsed.data

  const auth = await createRequestAuthClient()
  const { data, error } = await auth.signInWithPassword({ email, password, options: { captchaToken } })
  if (error || !data.user) {
    return { failed: { ok: false, message: messageForAuthError(error, MSG.invalidCredentials), canResend: error?.code === "email_not_confirmed" } }
  }

  // Suspended or pending-deletion accounts may not start a session.
  if ((await getAccountStatus(data.user.id)) !== "active") {
    await auth.signOut({ scope: "local" })
    return { failed: { ok: false, message: MSG.accountUnavailable } }
  }
  return { session: data.session }
}

export async function signInAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const result = await startSession(form)
  if ("failed" in result) return result.failed
  redirect(afterSignIn(safeNextPath(form.get("next")), await isOnboarded(result.session)))
}

/** Sign in from a dialog: the page underneath stays as it is and carries on. */
export async function signInHereAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const result = await startSession(form)
  return "failed" in result ? result.failed : { ok: true, signedIn: true }
}

export async function resendVerificationAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const blocked = notConfigured()
  if (blocked) return blocked
  const parsed = emailOnlySchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }

  const auth = await createRequestAuthClient()
  const { error } = await auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: confirmUrl(safeNextPath(form.get("next"))), captchaToken: parsed.data.captchaToken },
  })
  // Only rate limits and delivery problems are reported; everything else looks like success.
  if (error && (error.status === 429 || error.code === "captcha_failed" || error.code === "email_address_not_authorized")) return { ok: false, message: messageForAuthError(error) }
  return { ok: true, message: MSG.checkInbox }
}

export async function requestPasswordResetAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const blocked = notConfigured()
  if (blocked) return blocked
  const parsed = emailOnlySchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }

  const auth = await createRequestAuthClient()
  const { error } = await auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: confirmUrl("/account/update-password"),
    captchaToken: parsed.data.captchaToken,
  })
  if (error && (error.status === 429 || error.code === "captcha_failed")) return { ok: false, message: messageForAuthError(error) }
  return { ok: true, message: MSG.resetSent }
}

export async function updatePasswordAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const blocked = notConfigured()
  if (blocked) return blocked
  const parsed = updatePasswordSchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }

  const auth = await createRequestAuthClient()
  // getUser() asks the Auth server, so a revoked session cannot change the password.
  const { data: current } = await auth.getUser()
  if (!current.user) return { ok: false, message: MSG.sessionExpired }

  const { error } = await auth.updateUser({ password: parsed.data.password })
  if (error) {
    if (error.code === "weak_password" || error.code === "same_password") {
      return { ok: false, fieldErrors: { password: messageForAuthError(error) } }
    }
    return { ok: false, message: messageForAuthError(error) }
  }
  // A changed password should end every other session (e.g. a thief's).
  await auth.signOut({ scope: "others" })
  redirect("/")
}

export async function signOutAction(): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { ok: true, redirectTo: "/" }
  const auth = await createRequestAuthClient()
  // Revokes this device's refresh token on the server and clears the cookies.
  await auth.signOut({ scope: "local" })
  return { ok: true, redirectTo: "/" }
}
