"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  requestPasswordResetAction,
  resetPasswordAction,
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
import { useUsername, UsernameStatus } from "./username-field"
import { Tx, useTr } from "@/lib/i18n"
import { SITE_URL } from "@/lib/site"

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
          <Link href="/forgot-password" target={onSignedIn ? "_blank" : undefined} className="-my-2 py-2 text-sm font-medium text-amber-800 underline-offset-4 hover:underline">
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
  // Kept here, because React empties a form after each try.
  const [name, setName] = useState({ first: "", middle: "", last: "" })
  const [email, setEmail] = useState("")
  const { username, status, ideas, setUsername } = useUsername(name)
  // The server's answer is about the username that was sent, not about one typed since.
  const [sent, setSent] = useState("")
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
    <form ref={formRef} action={action} onSubmit={() => setSent(username)} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="grid gap-4 min-[24rem]:grid-cols-2">
        <Field label="First name" name="firstName" autoComplete="given-name" required maxLength={40} value={name.first} onChange={(e) => setName({ ...name, first: e.target.value })} error={state.fieldErrors?.firstName} />
        <Field label="Last name" name="lastName" autoComplete="family-name" required maxLength={40} value={name.last} onChange={(e) => setName({ ...name, last: e.target.value })} error={state.fieldErrors?.lastName} />
      </div>
      <Field label="Middle name (optional)" name="middleName" autoComplete="additional-name" maxLength={40} value={name.middle} onChange={(e) => setName({ ...name, middle: e.target.value })} error={state.fieldErrors?.middleName}
        hint={tr("Use your real name. Everyone can see it on your public profile. You can change that later.")} />
      <div className="space-y-1.5">
        <Field label="Username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={30} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())}
          error={sent === username ? state.fieldErrors?.username : undefined} hint={tr("Your profile address: {name}", { name: `${new URL(SITE_URL).host}/${username}` })} />
        <UsernameStatus status={sent === username && state.fieldErrors?.username ? "idle" : status} ideas={ideas} onPick={setUsername} />
      </div>
      <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={state.fieldErrors?.email} />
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

const WAIT = 60
/** Asks for the link, and after a minute for another one. Always the same answer, whether or not there is an account. */
export function ForgotPasswordForm() {
  const tr = useTr()
  const [state, action] = useActionState(requestPasswordResetAction, initial)
  const [email, setEmail] = useState("")
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (!state.ok) return
    const until = Date.now() + WAIT * 1000
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)))
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [state])
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.ok ? (
        <>
          <input type="hidden" name="email" value={email} />
          <FormMessage ok>{tr(state.message)}</FormMessage>
          <p className="text-sm text-gray-700">{tr("The link works once and expires after an hour. If it doesn't arrive, look in your spam folder and check the address: {name}", { name: email })}</p>
        </>
      ) : (
        <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={state.fieldErrors?.email} />
      )}
      <Turnstile resetKey={state} />
      <FormMessage ok={false}>{state.ok ? undefined : tr(state.message)}</FormMessage>
      <SubmitButton pendingLabel="Sending…" disabled={state.ok && left > 0}>{state.ok ? (left > 0 ? tr("Send again in {left} s", { left }) : tr("Send the link again")) : tr("Send reset link")}</SubmitButton>
    </form>
  )
}

function NewPasswordFields({ state }: { state: AuthFormState }) {
  const tr = useTr()
  return (
    <>
      <PasswordField label="New password" name="password" autoComplete="new-password" required minLength={PASSWORD_MIN} error={state.fieldErrors?.password} hint={tr("At least {PASSWORDMIN} characters, with letters and numbers.", { PASSWORDMIN: PASSWORD_MIN })} />
      <PasswordField label="Confirm new password" name="confirmPassword" autoComplete="new-password" required error={state.fieldErrors?.confirmPassword} />
      <FormMessage ok={state.ok}>{tr(state.message)}</FormMessage>
      <SubmitButton pendingLabel="Saving…">{tr("Update password")}</SubmitButton>
    </>
  )
}

/** From the link in the e-mail. A link that can't be used makes room for asking for a new one. */
export function ResetPasswordForm({ token }: { token: string }) {
  const tr = useTr()
  const [state, action] = useActionState(resetPasswordAction, token ? initial : { ok: false, expired: true, message: "This link has expired or was already used. Request a new one below." })
  if (state.expired) {
    return (
      <div className="space-y-4">
        <FormMessage ok={false}>{tr(state.message)}</FormMessage>
        <ForgotPasswordForm />
      </div>
    )
  }
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />
      <NewPasswordFields state={state} />
    </form>
  )
}

/** `askCurrent`: somebody signed in changes a password they know. */
export function UpdatePasswordForm({ askCurrent }: { askCurrent: boolean }) {
  const tr = useTr()
  const [state, action] = useActionState(updatePasswordAction, initial)
  return (
    <form action={action} className="space-y-4" noValidate>
      {askCurrent && (
        <>
          <PasswordField label="Current password" name="currentPassword" autoComplete="current-password" required error={state.fieldErrors?.currentPassword} />
          <div className="flex justify-end"><Link href="/account/update-password?forgot=1" className="-my-2 py-2 text-sm font-medium text-amber-800 underline-offset-4 hover:underline">{tr("Forgot password?")}</Link></div>
          <Turnstile resetKey={state} />
        </>
      )}
      <NewPasswordFields state={state} />
    </form>
  )
}
