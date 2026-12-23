"use client"

import { useActionState, useEffect, useState, type ReactNode } from "react"
import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { useSaveAccount } from "@/components/account/parts"
import { useAuth } from "@/components/auth/auth-provider"
import { Field, FormMessage, PasswordField, SubmitButton } from "@/components/auth/form-parts"
import { OAuthButtons } from "@/components/auth/oauth-buttons"
import { Turnstile } from "@/components/auth/turnstile"
import { useUsername, UsernameStatus } from "@/components/auth/username-field"
import { Btn, TextField } from "@/components/research/library/kit"
import { btn } from "@/components/research/library/styles"
import { changeEmailAction } from "@/lib/account/settings-actions"
import type { AccountResult } from "@/lib/account/actions"
import type { OAuthProvider } from "@/lib/auth/oauth"
import { change } from "@/lib/connect/actions"
import { useTr } from "@/lib/i18n"
import { SITE_URL } from "@/lib/site"
import { splitName } from "@/lib/names"
import { isPlaceholder } from "@/lib/usernames"
import { useRouter } from "next/navigation"
import { Dialog, Group, offline, Outcome, PageTitle, Row, Tag } from "./kit"

/** Proof that it's them: their password, or a sign-in with their provider when they have none. */
export function Proof({ hasPassword, providers, next, error, resetKey }: { hasPassword: boolean; providers: OAuthProvider[]; next: string; error?: string; resetKey: unknown }) {
  const tr = useTr()
  return (
    <>
      {hasPassword ? (
        <PasswordField label="Your password" name="password" autoComplete="current-password" error={error} />
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-stone-700">{tr("First confirm that it's you. You'll come back to this page and have 10 minutes.")}</p>
          <OAuthButtons providers={providers} next={next} bare />
        </div>
      )}
      <Turnstile resetKey={resetKey} />
    </>
  )
}

const EMAIL_NEWS: Record<string, AccountResult> = {
  changed: { ok: true, message: "Your email address was changed." },
  half: { ok: true, message: "One of two links is confirmed. Now open the link in the other email." },
  failed: { ok: false, message: "That link is invalid or has expired. Please request a new one." },
}

type Props = { name: string | null; username: string | null; memberSince: ReactNode; email: string; newEmail: string | null; hasPassword: boolean; providers: OAuthProvider[]; news?: string }
export function AccountSettings({ name, username, memberSince, email, newEmail, hasPassword, providers, news }: Props) {
  const tr = useTr()
  const [changing, setChanging] = useState(false)
  return (
    <>
      <PageTitle title="Account">Who you are on Kalyan, and how you sign in.</PageTitle>
      <Outcome result={(news && Object.hasOwn(EMAIL_NEWS, news) && EMAIL_NEWS[news]) || null} />
      <Group title="Your details">
        <NameForm known={name ?? ""} />
        {username && <UsernameForm known={username} name={name} />}
        <LinkRow href="/profile" label="Photo, birth details and interests" desc="On your profile page." />
        <LinkRow href="/account/professional" label="Professional profile" desc="What other people see about you." />
      </Group>
      <Group title="Email and password">
        <Row label="Email" desc={email} badge={newEmail && <Tag>{tr("Change not confirmed yet")}</Tag>}>
          <Btn tone="plain" onClick={() => setChanging(true)}>{tr("Change email")}</Btn>
        </Row>
        {newEmail && <p className="px-4 py-4 text-sm text-stone-700 sm:px-6">{tr("Waiting for the links sent for {email}. Until then your email stays as it is.", { email: newEmail })}</p>}
        <Row label="Password" desc={hasPassword ? "Changing it signs you out on your other devices." : "You sign in without a password. You can add one, to sign in with your email address too."}>
          <Link href="/account/update-password" className={btn("plain")}>{tr(hasPassword ? "Change password" : "Add a password")}</Link>
        </Row>
      </Group>
      <Group title="Membership">
        <Row label="Member since" desc={memberSince} />
        <LinkRow href="/settings/data#delete" label="Delete account" desc="Together with the other choices about your data." />
      </Group>
      {changing && <EmailDialog hasPassword={hasPassword} providers={providers} onClose={() => setChanging(false)} />}
    </>
  )
}

export function LinkRow({ href, label, desc }: { href: string; label: string; desc?: string }) {
  const tr = useTr()
  return (
    <Link href={href} className="flex min-h-14 items-center justify-between gap-4 px-4 py-4 outline-none transition-colors hover:bg-stone-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600 sm:px-6">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-stone-950">{tr(label)}</span>
        {desc && <span className="mt-0.5 block text-sm text-stone-600">{tr(desc)}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-stone-500" aria-hidden />
    </Link>
  )
}

/** Save and Cancel are there while something is changed. */
function Buttons({ busy, onCancel, disabled }: { busy: boolean; onCancel: () => void; disabled?: boolean }) {
  const tr = useTr()
  return (
    <div className="flex flex-wrap gap-2">
      <Btn type="submit" busy={busy} disabled={disabled}>{tr("Save")}</Btn>
      <Btn tone="plain" disabled={busy} onClick={onCancel}>{tr("Cancel")}</Btn>
    </div>
  )
}

function NameForm({ known }: { known: string }) {
  const { save, pending, result } = useSaveAccount()
  const [value, setValue] = useState(known)
  const [saved, setSaved] = useState(known)
  const changed = value !== saved
  return (
    <form noValidate className="space-y-3 px-4 py-4 sm:px-6" onSubmit={(e) => (e.preventDefault(), save({ name: value }, () => setSaved(value)))}>
      <TextField label="Full name" name="name" autoComplete="name" maxLength={80} value={value} onChange={setValue} className="max-w-md" aria-invalid={result?.fieldErrors ? true : undefined} />
      {changed && <Buttons busy={pending} disabled={!value.trim()} onCancel={() => setValue(saved)} />}
      {(result && !result.ok) || (!changed && result) ? <Outcome result={result} /> : null}
    </form>
  )
}

function UsernameForm({ known, name }: { known: string; name: string | null }) {
  const tr = useTr()
  const router = useRouter()
  const { refresh } = useAuth()
  const [saved, setSaved] = useState(known)
  const { username, status, refused, ideas, setUsername } = useUsername(splitName(name), saved)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<AccountResult | null>(null)
  const clean = username.trim().toLowerCase()
  const type = (v: string) => (setUsername(v.toLowerCase()), setResult(null))
  const save = async () => {
    setBusy(true)
    const r = await change("username", { p_slug: clean }).catch(offline)
    setBusy(false)
    setResult(r.ok ? { ok: true, message: "Saved." } : r)
    if (!r.ok) return
    setSaved(clean)
    setUsername(null)
    void refresh()
    router.refresh()
  }
  return (
    <form noValidate className="space-y-3 px-4 py-4 sm:px-6" onSubmit={(e) => (e.preventDefault(), void save())}>
      <TextField label="Username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={30} value={username} onChange={type} className="max-w-md" aria-invalid={refused || undefined}
        hint={tr("Your profile address is {name}. You can change it 3 times a month, and old addresses lead to the new one.", { name: `${new URL(SITE_URL).host}/${clean || saved}` })} />
      {(clean !== saved || isPlaceholder(saved)) && <UsernameStatus status={status} ideas={ideas} onPick={type} />}
      {clean !== saved && <Buttons busy={busy} disabled={!clean || refused} onCancel={() => (setUsername(null), setResult(null))} />}
      <Outcome result={result} />
    </form>
  )
}

function EmailDialog({ hasPassword, providers, onClose }: { hasPassword: boolean; providers: OAuthProvider[]; onClose: () => void }) {
  const tr = useTr()
  const router = useRouter()
  const [state, action] = useActionState(changeEmailAction, { ok: false })
  // Kept here, because React empties a form after each try.
  const [email, setEmail] = useState("")
  useEffect(() => {
    if (state.ok) router.refresh()
  }, [state, router])
  return (
    <Dialog title="Change email" onClose={onClose}>
      {state.ok ? (
        <div className="space-y-4">
          <Outcome result={state} />
          <Btn onClick={onClose}>{tr("Close")}</Btn>
        </div>
      ) : (
        <form action={action} noValidate className="space-y-4">
          <Field label="New email address" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={state.fieldErrors?.email} autoFocus />
          <Proof hasPassword={hasPassword} providers={providers} next="/settings" error={state.fieldErrors?.password} resetKey={state} />
          <FormMessage ok={false}>{state.message}</FormMessage>
          <SubmitButton pendingLabel="Sending…">{tr("Send the confirmation links")}</SubmitButton>
        </form>
      )}
    </Dialog>
  )
}
