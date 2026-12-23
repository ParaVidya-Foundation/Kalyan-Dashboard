"use server"

import { noteSecurity } from "@/lib/server/notices"
import { redirect } from "next/navigation"
import type { Session } from "@supabase/supabase-js"
import { SITE_URL } from "@/lib/site"
import { isSupabaseConfigured } from "@/lib/server/env"
import { afterSignIn } from "@/lib/account/details"
import { getAccountStatus, isOnboarded } from "@/lib/server/accounts"
import { createRequestAuthClient } from "@/lib/server/supabase"
import { checkUsername } from "@/lib/server/usernames"
import { joinName } from "@/lib/names"
import { USERNAME_TROUBLE } from "@/lib/usernames"
import { MSG, messageForAuthError } from "./messages"
import { isRecovery, signInMethodsOf } from "./recent"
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
  /** The reset link can't be used (any more): offer a new one. */
  expired?: boolean
  /** The reset link was accepted and only the new password is still missing. */
  opened?: boolean
}

/** Supabase lets one address have an e-mail a minute, and only says so for addresses that have an account. */
const sentJustNow = (error: { code?: string } | null) => error?.code === "over_email_send_rate_limit"
/** At least this long, so that the time an e-mail takes doesn't tell whether there is an account. */
const steady = async <R>(work: Promise<R>): Promise<R> => (await Promise.all([work, new Promise((done) => setTimeout(done, 2000))]))[0]

/**
 * Notes for the site's owner that Supabase did not do what was asked, as visitors are not always told. No addresses.
 * True when it refused before looking at any account, so that saying so gives nothing away.
 */
function trouble(what: string, error: { code?: string; status?: number } | null): boolean {
  if (!error || sentJustNow(error)) return false
  const refused = !error.status || error.status === 401 || error.status === 403
  if (refused || error.status! >= 500) console.error(`Supabase Auth: ${what} failed`, { status: error.status, code: error.code })
  return refused && !error.code?.startsWith("user_")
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
  const { firstName, middleName = "", lastName, username, email, password, captchaToken } = parsed.data
  const parts = { first: firstName, middle: middleName, last: lastName }
  const check = await checkUsername(username, parts, null)
  if (check?.state && check.state !== "free") return { ok: false, fieldErrors: { username: USERNAME_TROUBLE[check.state] } }
  const next = safeNextPath(form.get("next"))

  const auth = await createRequestAuthClient()
  const { data, error } = await steady(auth.signUp({
    email,
    password,
    options: {
      // The database gives the username when the address is confirmed.
      data: { full_name: joinName(parts), first_name: firstName, middle_name: middleName, last_name: lastName, username, terms_version: TERMS_VERSION },
      emailRedirectTo: confirmUrl(next),
      captchaToken,
    },
  }))
  if (error) {
    trouble("sign-up", error)
    // Password problems are about the input, not the account, so they are safe to show.
    if (error.code === "weak_password") return { ok: false, fieldErrors: { password: MSG.weakPassword } }
    if (!sentJustNow(error)) return { ok: false, message: messageForAuthError(error) }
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
    trouble("sign-in", error)
    return { failed: { ok: false, message: messageForAuthError(error), canResend: error?.code === "email_not_confirmed" } }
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
  const { error } = await steady(auth.resend({
    type: "signup",
    email: parsed.data.email,
    options: { emailRedirectTo: confirmUrl(safeNextPath(form.get("next"))), captchaToken: parsed.data.captchaToken },
  }))
  if (trouble("resend", error)) return { ok: false, message: MSG.emailUnavailable }
  // Only rate limits and delivery problems are reported; everything else looks like success.
  if (error && !sentJustNow(error) && (error.status === 429 || error.code === "captcha_failed" || error.code === "email_address_not_authorized")) return { ok: false, message: messageForAuthError(error) }
  return { ok: true, message: MSG.checkInbox }
}

export async function requestPasswordResetAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const blocked = notConfigured()
  if (blocked) return blocked
  const parsed = emailOnlySchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }

  const auth = await createRequestAuthClient()
  const { error } = await steady(auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: confirmUrl("/account/update-password"),
    captchaToken: parsed.data.captchaToken,
  }))
  if (trouble("recover", error)) return { ok: false, message: MSG.emailUnavailable }
  if (error && !sentJustNow(error) && (error.status === 429 || error.code === "captcha_failed")) return { ok: false, message: messageForAuthError(error) }
  return { ok: true, message: MSG.resetSent }
}

/**
 * A new password from the link in the e-mail. The link is used up only now, not when it is opened: mail programs
 * that look at links beforehand can't spend it, and nobody is signed in by opening it.
 */
export async function resetPasswordAction(prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const blocked = notConfigured()
  if (blocked) return blocked
  const parsed = updatePasswordSchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, opened: prev.opened, fieldErrors: fieldErrorsOf(parsed.error) }

  // Opened on an earlier try whose password was refused: the session of that link goes on.
  if (!prev.opened) {
    const token = String(form.get("token") ?? "")
    if (!token || token.length > 200) return { ok: false, expired: true, message: MSG.resetLinkInvalid }
    const auth = await createRequestAuthClient()
    const { data, error } = await auth.verifyOtp({ type: "recovery", token_hash: token })
    if (error?.status === 429) return { ok: false, message: MSG.rateLimited }
    if (error || !data.user) return { ok: false, expired: true, message: MSG.resetLinkInvalid }
    if ((await getAccountStatus(data.user.id)) !== "active") {
      await auth.signOut({ scope: "local" })
      return { ok: false, message: MSG.accountUnavailable }
    }
  }
  return { ...(await setPassword(parsed.data)), opened: true }
}

export async function updatePasswordAction(_prev: AuthFormState, form: FormData): Promise<AuthFormState> {
  const blocked = notConfigured()
  if (blocked) return blocked
  const parsed = updatePasswordSchema.safeParse(formToObject(form))
  return parsed.success ? setPassword(parsed.data) : { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }
}

/** Sets the password of whoever is signed in. Supabase asks for the one until now, except after a reset link. */
async function setPassword({ password, currentPassword, captchaToken }: { password: string; currentPassword?: string; captchaToken?: string }): Promise<AuthFormState> {
  const auth = await createRequestAuthClient()
  // getUser() asks the Auth server, so a revoked session cannot change the password.
  const { data: current } = await auth.getUser()
  const user = current.user
  if (!user) return { ok: false, message: MSG.sessionExpired }
  const { data: token } = await auth.getClaims()
  const known = signInMethodsOf(user.app_metadata).includes("email") && !isRecovery(token?.claims.amr)
  if (known && !currentPassword) return { ok: false, fieldErrors: { currentPassword: "Enter your current password." } }

  const save = () => auth.updateUser({ password, ...(known && { current_password: currentPassword }) })
  let { error } = await save()
  // Supabase wants a sign-in within the last day. They have just typed their password, so do it with that.
  if (error?.code === "reauthentication_needed" && known && user.email) {
    const again = await auth.signInWithPassword({ email: user.email, password: currentPassword!, options: { captchaToken } })
    error = again.error ?? (await save()).error
  }
  if (error) {
    // Two-step sign-in is on: the code first, then back here.
    if (error.code === "insufficient_aal") redirect("/account/security?next=/account/update-password")
    if (["current_password_invalid", "current_password_mismatch", "invalid_credentials"].includes(error.code ?? "")) return { ok: false, fieldErrors: { currentPassword: "That password is incorrect." } }
    if (error.code === "weak_password" || error.code === "same_password") return { ok: false, fieldErrors: { password: messageForAuthError(error) } }
    return { ok: false, message: messageForAuthError(error) }
  }
  // A changed password should end every other session (e.g. a thief's).
  await auth.signOut({ scope: "others" })
  await noteSecurity("password")
  redirect("/reset-password?done=1")
}

export async function signOutAction(): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { ok: true, redirectTo: "/" }
  const auth = await createRequestAuthClient()
  // Revokes this device's refresh token on the server and clears the cookies.
  await auth.signOut({ scope: "local" })
  return { ok: true, redirectTo: "/" }
}
