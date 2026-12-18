"use client"

import Link from "next/link"
import { useEffect, useId, useState, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Loader2, LogIn } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { FormMessage } from "@/components/auth/form-parts"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { updateAccountAction, type AccountResult } from "@/lib/account/actions"
import type { AccountUpdate } from "@/lib/account/preferences"
import { useTr } from "@/lib/i18n"

/** Save changes, then refresh the signed-in user shown in the header and used by the charts. */
export function useSaveAccount() {
  const router = useRouter()
  const { refresh } = useAuth()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<AccountResult | null>(null)
  const save = (update: AccountUpdate, onSaved?: () => void) => {
    setResult(null)
    start(async () => {
      const r = await updateAccountAction(update).catch((): AccountResult => ({ ok: false, message: "Couldn't reach the server. Check your connection and try again." }))
      setResult(r)
      if (!r.ok) return
      await refresh()
      router.refresh()
      onSaved?.()
    })
  }
  return { save, pending, result }
}

/** After a failed check, take the person to the first field that needs attention. */
export function useFocusFirstError(result: AccountResult | null) {
  useEffect(() => {
    if (result?.fieldErrors) document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus()
  }, [result])
}

export function Panel({ eyebrow, title, icon, id, children }: { id?: string; eyebrow: string; title: string; icon?: ReactNode; children: ReactNode }) {
  const tr = useTr()
  return (
    <section id={id} className="rounded-3xl border border-yellow-100 bg-gradient-to-b from-yellow-50 to-white p-5 shadow-sm in-data-plain:rounded-none in-data-plain:border-0 in-data-plain:bg-none in-data-plain:p-0 in-data-plain:shadow-none sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.25em] text-yellow-800 in-data-plain:hidden">{tr(eyebrow)}</p>
          <h2 className="mt-1 font-playfair text-2xl text-gray-900 in-data-plain:font-inter in-data-plain:text-lg in-data-plain:font-semibold">{tr(title)}</h2>
        </div>
        <span className="in-data-plain:hidden">{icon}</span>
      </div>
      {children}
    </section>
  )
}

export function SelectField({ label, value, options, onChange, hint }: { label: string; value: string; options: Record<string, string>; onChange: (v: string) => void; hint?: string }) {
  const tr = useTr()
  const id = useId()
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{tr(label)}</Label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-md border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-yellow-300"
      >
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {tr(v)}
          </option>
        ))}
      </select>
      {hint && <p className="text-xs text-gray-500">{tr(hint)}</p>}
    </div>
  )
}

export function SaveBar({ pending, result, label = "Save", onCancel }: { onCancel?: () => void; pending: boolean; result: AccountResult | null; label?: string }) {
  const tr = useTr()
  return (
    <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
      <FormMessage ok={!!result?.ok}>{tr(result?.message)}</FormMessage>
      {onCancel && (
        <Button type="button" variant="ghost" disabled={pending} onClick={onCancel} className="rounded-full">
          {tr("Cancel")}
        </Button>
      )}
      <Button type="submit" disabled={pending} className="rounded-full bg-yellow-500 px-6 text-gray-900 hover:bg-yellow-400">
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {pending ? tr("Saving…") : tr(label)}
      </Button>
    </div>
  )
}

export function SignInPrompt({ next, children }: { next: string; children: ReactNode }) {
  const tr = useTr()
  return (
    <Panel eyebrow="Account" title="You're not signed in" icon={<LogIn className="h-5 w-5 text-yellow-600" aria-hidden />}>
      <p className="max-w-xl text-sm text-gray-600">{tr(children)}</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild className="rounded-full bg-yellow-500 px-6 text-gray-900 hover:bg-yellow-400">
          <Link href={`/login?next=${encodeURIComponent(next)}`}>{tr("Sign in")}</Link>
        </Button>
        <Button asChild variant="outline" className="rounded-full border-yellow-200 px-6">
          <Link href={`/signup?next=${encodeURIComponent(next)}`}>{tr("Create account")}</Link>
        </Button>
      </div>
    </Panel>
  )
}
