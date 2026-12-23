"use client"

import { useActionState, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Field, FormMessage, SubmitButton } from "@/components/auth/form-parts"
import { Btn } from "@/components/research/library/kit"
import { SavedCharts } from "@/components/users/saved-charts"
import { deleteAccountAction, type AccountResult } from "@/lib/account/actions"
import { deleteBirthDataAction } from "@/lib/account/profile-actions"
import type { OAuthProvider } from "@/lib/auth/oauth"
import { useTr } from "@/lib/i18n"
import { deleteSaved, type SavedReport } from "@/lib/numerology/client"
import { showDate } from "@/lib/numerology/report"
import type { Account } from "@/lib/server/account"
import { withdrawAccountCharts, useKundliStore, useStoreHydrated } from "@/lib/store"
import { Proof } from "./account"
import { Dialog, Group, offline, Outcome, PageTitle, Row } from "./kit"

type Props = { account: Account; reports: SavedReport[] | null; hasPassword: boolean; providers: OAuthProvider[] }
export function DataSettings({ account, reports, hasPassword, providers }: Props) {
  const tr = useTr()
  const [deleting, setDeleting] = useState(false)
  return (
    <>
      <PageTitle title="Your data">What Kalyan keeps for you. Take a copy, or delete it.</PageTitle>
      <div data-plain className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-6 [&_h2]:text-base"><SavedCharts account={account} /></div>
      <Reports reports={reports} />
      <Group title="Birth time reports">
        <Row label="Birth time rectification" desc="Reports you saved, with the life events in them. Open one to delete it." inline>
          <Link href="/birth-time-rectification" className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-amber-800 underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-amber-600">{tr("Open")}</Link>
        </Row>
      </Group>
      <Export />
      <Group title="Delete" danger id="delete">
        <BirthData stored={!!account.details?.birthConsentAt} />
        <Row label="Delete account" desc="Deletes your account, photo, birth details and saved charts for good. Kundlis kept only in this browser stay here.">
          <Btn tone="danger" onClick={() => setDeleting(true)}>{tr("Delete account…")}</Btn>
        </Row>
      </Group>
      {deleting && <DeleteDialog hasPassword={hasPassword} providers={providers} onClose={() => setDeleting(false)} />}
    </>
  )
}

function Reports({ reports }: { reports: SavedReport[] | null }) {
  const tr = useTr()
  const router = useRouter()
  const [asking, setAsking] = useState<SavedReport | null>(null)
  const [pending, start] = useTransition()
  const [result, setResult] = useState<AccountResult | null>(null)
  const remove = (id: string) =>
    start(async () => {
      const r = await deleteSaved(id).then(() => ({ ok: true, message: "The report was deleted." }), (e) => ({ ok: false, message: e instanceof Error ? e.message : "Something went wrong. Please try again." }))
      setResult(r)
      setAsking(null)
      if (r.ok) router.refresh()
    })
  // Reports are downloaded now; this lists what was saved before, so that it can be deleted.
  if (reports?.length === 0 && !result) return null
  return (
    <Group title="Your saved reports">
      {result && <div className="px-4 py-4 sm:px-6"><Outcome result={result} /></div>}
      {!reports && <Row label="Your reports can't be shown right now." desc="Please try again later." />}
      {reports?.map((r) => (
        <Row key={r.id} label={<span>{r.label}</span>} desc={<span>{showDate(r.date)}</span>} inline>
          <Btn tone="plain" aria-label={tr("Delete {name}", { name: r.label })} onClick={() => (setResult(null), setAsking(r))}>{tr("Delete")}</Btn>
        </Row>
      ))}
      {asking && (
        <Dialog title="Delete this report?" onClose={() => setAsking(null)}>
          <p className="break-words text-sm text-stone-700">{asking.label}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn tone="danger" busy={pending} onClick={() => remove(asking.id)}>{tr("Delete")}</Btn>
            <Btn tone="plain" disabled={pending} onClick={() => setAsking(null)}>{tr("Cancel")}</Btn>
          </div>
        </Dialog>
      )}
    </Group>
  )
}

function Export() {
  const tr = useTr()
  const ready = useStoreHydrated()
  const kundlis = useKundliStore((s) => s.savedCharts)
  const [pending, start] = useTransition()
  const [result, setResult] = useState<AccountResult | null>(null)
  const download = () =>
    start(async () => {
      setResult(null)
      const data = await fetch("/api/account/export", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      if (!data) return setResult({ ok: false, message: "Your data couldn't be collected. Please try again." })
      const exportedAt = new Date().toISOString()
      const url = URL.createObjectURL(new Blob([JSON.stringify({ exportedAt, ...data, kundlisInThisBrowser: kundlis }, null, 2)], { type: "application/json" }))
      const a = document.createElement("a")
      a.href = url
      a.download = `kalyan-data-${exportedAt.slice(0, 10)}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setResult({ ok: true, message: "Your download has started." })
    })
  return (
    <Group title="A copy of your data">
      <Row label="Download my data" desc="Your profile, settings, charts, reports, articles, papers and activity, as a JSON file. Pictures and uploaded files are not included.">
        <Btn tone="plain" busy={pending} disabled={!ready} onClick={download}>{tr("Download")}</Btn>
      </Row>
      {result && <div className="px-4 py-4 sm:px-6"><Outcome result={result} /></div>}
    </Group>
  )
}

function BirthData({ stored }: { stored: boolean }) {
  const tr = useTr()
  const router = useRouter()
  const [asking, setAsking] = useState(false)
  const [pending, start] = useTransition()
  const [result, setResult] = useState<AccountResult | null>(null)
  const remove = () =>
    start(async () => {
      const r = await deleteBirthDataAction().catch(offline)
      setResult(r)
      setAsking(false)
      if (!r.ok) return
      await withdrawAccountCharts()
      router.refresh()
    })
  return (
    <>
      <Row label="Delete birth data" desc={stored ? "Removes your birth details, saved charts and birth time reports. Your account stays." : "No birth data is stored in your account."}>
        {stored && <Btn tone="danger" onClick={() => setAsking(true)}>{tr("Delete birth data…")}</Btn>}
      </Row>
      {result && <div className="px-4 py-4 sm:px-6"><Outcome result={result} /></div>}
      {asking && (
        <Dialog title="Delete birth data?" onClose={() => setAsking(false)}>
          <p className="text-sm text-stone-700">{tr("Your birth details, saved charts and birth time reports are deleted for good.")}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn tone="danger" busy={pending} onClick={remove}>{tr("Delete")}</Btn>
            <Btn tone="plain" disabled={pending} onClick={() => setAsking(false)}>{tr("Cancel")}</Btn>
          </div>
        </Dialog>
      )}
    </>
  )
}

function DeleteDialog({ hasPassword, providers, onClose }: { hasPassword: boolean; providers: OAuthProvider[]; onClose: () => void }) {
  const tr = useTr()
  const [state, action] = useActionState(deleteAccountAction, { ok: false })
  return (
    <Dialog title="Delete account" onClose={onClose}>
      <form action={action} className="space-y-4" noValidate>
        <p className="text-sm text-stone-700">{tr("This can't be undone. Download your data first if you want to keep a copy.")}</p>
        <Proof hasPassword={hasPassword} providers={providers} next="/settings/data" error={state.fieldErrors?.password} resetKey={state} />
        <Field label="Type DELETE to confirm" name="confirm" autoComplete="off" error={state.fieldErrors?.confirm} />
        <FormMessage ok={false}>{state.message}</FormMessage>
        <div className="[&_button]:bg-red-600 [&_button]:hover:bg-red-700"><SubmitButton pendingLabel="Deleting…">{tr("Delete my account permanently")}</SubmitButton></div>
        <Btn tone="plain" className="w-full" onClick={onClose}>{tr("Keep my account")}</Btn>
      </form>
    </Dialog>
  )
}
