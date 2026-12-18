"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { confirmMfa, removeMfa, startMfa, type MfaResult } from "@/lib/auth/mfa-actions"
import { useTr } from "@/lib/i18n"
import { Field, FormMessage } from "./form-parts"

export function TwoStep({ factors, confirmed, next }: { factors: { id: string; createdAt: string }[]; confirmed: boolean; next: string }) {
  const tr = useTr()
  const router = useRouter()
  const [pending, start] = useTransition()
  const [problem, setProblem] = useState<string | null>(null)
  const [enrol, setEnrol] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const run = (work: () => Promise<MfaResult>, done: (result: Extract<MfaResult, { ok: true }>) => void) =>
    start(async () => {
      const result = await work().catch((): MfaResult => ({ ok: false, message: "Couldn't reach the server. Please try again." }))
      setProblem(result.ok ? null : result.message)
      if (result.ok) done(result)
    })
  const asking = enrol?.id ?? (confirmed ? null : factors[0]?.id)
  const finish = () => {
    setEnrol(null)
    if (next) router.push(next)
    router.refresh()
  }
  return (
    <div className="space-y-5 text-sm text-gray-700">
      {factors.length > 0 && confirmed && !enrol && <FormMessage ok>{tr("Two-step sign-in is on, and confirmed in this browser.")}</FormMessage>}
      {enrol && (
        <div className="space-y-3">
          <p>{tr("1. Scan this with an authenticator app, such as Google Authenticator, Microsoft Authenticator or Aegis.")}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- a picture inside the page itself */}
          <img src={enrol.qr} alt={tr("QR code for your authenticator app")} width={200} height={200} className="mx-auto rounded-xl border border-gray-200 bg-white p-2" />
          <p>{tr("Or type this key into the app:")} <code className="break-all font-mono text-gray-900">{enrol.secret}</code></p>
          <p>{tr("2. Enter the code the app shows.")}</p>
        </div>
      )}
      {asking && (
        <form className="space-y-4" onSubmit={(e) => {
          e.preventDefault()
          const code = String(new FormData(e.currentTarget).get("code"))
          run(() => confirmMfa(asking, code), finish)
        }}>
          <Field label="Six-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus />
          <Button type="submit" disabled={pending} className="h-11 w-full rounded-full">{tr("Confirm")}</Button>
        </form>
      )}
      {!asking && (
        <Button disabled={pending} variant={factors.length ? "outline" : "default"} className="h-11 w-full rounded-full" onClick={() => run(startMfa, (r) => setEnrol(r.enrol ?? null))}>
          {factors.length ? tr("Add a second device") : tr("Set it up")}
        </Button>
      )}
      {problem && <FormMessage ok={false}>{tr(problem)}</FormMessage>}
      {confirmed && factors.length > 0 && !enrol && (
        <ul className="space-y-2 border-t border-gray-200 pt-4">
          {factors.map((f, i) => (
            <li key={f.id} className="flex items-center justify-between gap-3">
              <span>{tr("Device {n}", { n: i + 1 })}</span>
              <Button variant="outline" disabled={pending} className="h-11 rounded-full" onClick={() => run(() => removeMfa(f.id), () => router.refresh())}>{tr("Remove")}</Button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-gray-600">{tr("Add a second device if you can. If you lose them all, only the site's owner can let you back in.")}</p>
    </div>
  )
}
