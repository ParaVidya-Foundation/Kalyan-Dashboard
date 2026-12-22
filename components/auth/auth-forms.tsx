"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  requestPasswordResetAction,
  resendVerificationAction,
  signInAction,
  signInHereAction,
  signUpAction,
  updatePasswordAction,
  type AuthFormState,
} from "@/lib/auth/actions"
import { PASSWORD_MIN } from "@/lib/auth/schemas"
import { Field, FormMessage, PasswordField, SubmitButton } from "./form-parts"
import { Turnstile } from "./turnstile"
import { Tx, useTr } from "@/lib/i18n"

const initial: AuthFormState = { ok: false }

/** With `onSignedIn` the form stays on its page and reports back; without it the server redirects to `next`. */
export function LoginForm({ next, initialError, onSignedIn }: { next: string; initialError?: string; onSignedIn?: () => void }) {
  const tr = useTr()
  const [state, action] = useActionState(
    onSignedIn
      ? async (prev: AuthFormState, form: FormData) => {
          const result = await signInHereAction(prev, form)
          // Straight away, not in an effect: with new session cookies the answer also carries the whole
          // page, and React can fail to wake up for it. An effect would then never run.
          if (result.signedIn) onSignedIn()
          return result
        }
      : signInAction,
    initial,
  )
  const [email, setEmail] = useState("")
  const message = state === initial ? initialError : state.message

  return (
    <div className="space-y-5">
      <form action={action} className="space-y-4" noValidate>
        <input type="hidden" name="next" value={next} />
        <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={state.fieldErrors?.email} />
        <PasswordField label="Password" name="password" autoComplete="current-password" required error={state.fieldErrors?.password} />
        <div className="flex justify-end">
          <Link href="/forgot-password" target={onSignedIn ? "_blank" : undefined} className="text-xs font-medium text-amber-700 hover:underline">
            {tr("Forgot password?")}
          </Link>
        </div>
        <Turnstile resetKey={state} />
        <FormMessage ok={false}>{state.ok ? undefined : tr(message)}</FormMessage>
        <SubmitButton pendingLabel="Signing in…">{tr("Sign in")}</SubmitButton>
      </form>
      {state.canResend && <ResendVerification email={email} next={next} />}
    </div>
  )
}

function ResendVerification({ email, next }: { email: string; next: string }) {
  const tr = useTr()
  const [state, action] = useActionState(resendVerificationAction, initial)
  return (
    <form action={action} className="space-y-3 rounded-xl border border-amber-100 bg-amber-50/60 p-3">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="next" value={next} />
      <Turnstile resetKey={state} />
      <FormMessage ok={state.ok}>{state.message ?? state.fieldErrors?.email}</FormMessage>
      <SubmitButton pendingLabel="Sending…">{tr("Resend confirmation email")}</SubmitButton>
    </form>
  )
}

type SignUpProps = {
  next: string
  onSignedIn?: () => void
  onConfirmSent?: () => void
  /** Shows the sign-in form in place of a link to /login. */
  onSwitch?: () => void
}

export function SignUpForm({ next, onSignedIn, onConfirmSent, onSwitch }: SignUpProps) {
  const tr = useTr()
  const [state, action] = useActionState(signUpAction, initial)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (!state.ok) return
    formRef.current?.reset()
    if (state.signedIn && onSignedIn) onSignedIn()
    else onConfirmSent?.()
    // Once per answer from the server, whatever the parent passes on later renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  if (state.ok) {
    return (
      <div className="space-y-4 text-center">
        <FormMessage ok>{tr(state.message)}</FormMessage>
        <p className="text-sm text-gray-600">{tr("The link expires in 1 hour. Didn't get it? Check your spam folder, then try signing in to resend it.")}</p>
        {onSwitch ? (
          <>
            <p className="text-sm text-gray-600">{tr("Open the link in this browser and your Kundli will be ready. If you open it on another device, sign in here afterwards.")}</p>
            <button type="button" onClick={onSwitch} className="min-h-11 text-sm font-medium text-amber-800 hover:underline">
              {tr("I've confirmed, sign in")}
            </button>
          </>
        ) : (
          <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-sm font-medium text-amber-700 hover:underline">
            {tr("Back to sign in")}
          </Link>
        )}
      </div>
    )
  }

  return (
    <form ref={formRef} action={action} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <Field label="Name" name="name" autoComplete="name" required maxLength={80} error={state.fieldErrors?.name} hint={tr("Everyone can see your name on your public profile. You can change that later.")} />
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" required error={state.fieldErrors?.email} />
      <PasswordField
        label="Password"
        name="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        error={state.fieldErrors?.password}
        hint={tr("At least {PASSWORDMIN} characters, with letters and numbers.", { PASSWORDMIN: PASSWORD_MIN })}
      />
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" name="acceptTerms" className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-amber-600" aria-invalid={state.fieldErrors?.acceptTerms ? true : undefined} />
        <span>
          <Tx k="I agree to the {terms} and {privacy}" v={{ terms: <Link href="/terms" target="_blank" className="font-medium text-amber-700 hover:underline">{tr("Terms")}</Link>, privacy: <Link href="/privacy" target="_blank" className="font-medium text-amber-700 hover:underline">{tr("Privacy Policy")}</Link> }} />
          .
        </span>
      </label>
      {state.fieldErrors?.acceptTerms && <p className="-mt-2 text-xs text-red-600">{tr(state.fieldErrors.acceptTerms)}</p>}
      <Turnstile resetKey={state} />
      <FormMessage ok={false}>{tr(state.message)}</FormMessage>
      <SubmitButton pendingLabel="Creating account…">{tr("Create account")}</SubmitButton>
    </form>
  )
}

export function ForgotPasswordForm() {
  const tr = useTr()
  const [state, action] = useActionState(requestPasswordResetAction, initial)
  if (state.ok) return <FormMessage ok>{tr(state.message)}</FormMessage>
  return (
    <form action={action} className="space-y-4" noValidate>
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" required error={state.fieldErrors?.email} />
      <Turnstile resetKey={state} />
      <FormMessage ok={false}>{tr(state.message)}</FormMessage>
      <SubmitButton pendingLabel="Sending…">{tr("Send reset link")}</SubmitButton>
    </form>
  )
}

export function UpdatePasswordForm() {
  const tr = useTr()
  const [state, action] = useActionState(updatePasswordAction, initial)
  return (
    <form action={action} className="space-y-4" noValidate>
      <PasswordField
        label="New password"
        name="password"
        autoComplete="new-password"
        required
        minLength={PASSWORD_MIN}
        error={state.fieldErrors?.password}
        hint={tr("At least {PASSWORDMIN} characters, with letters and numbers.", { PASSWORDMIN: PASSWORD_MIN })}
      />
      <PasswordField label="Confirm new password" name="confirmPassword" autoComplete="new-password" required error={state.fieldErrors?.confirmPassword} />
      <FormMessage ok={state.ok}>{tr(state.message)}</FormMessage>
      <SubmitButton pendingLabel="Saving…">{tr("Update password")}</SubmitButton>
    </form>
  )
}
