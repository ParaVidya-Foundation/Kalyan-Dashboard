"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Orbit } from "lucide-react"
import { Panel, SaveBar, useFocusFirstError } from "@/components/account/parts"
import { WhenFields, WhereFields, birthDraftFrom, whenErrors, whereErrors } from "@/components/account/profile-fields"
import { FormMessage } from "@/components/auth/form-parts"
import { Button } from "@/components/ui/button"
import type { AccountResult } from "@/lib/account/actions"
import { deleteChartAction, saveOwnBirthAction } from "@/lib/account/profile-actions"
import { useOpenAccountChart } from "@/lib/account-charts"
import { formatBirthDate, formatBirthTime } from "@/lib/format-birth"
import type { Account } from "@/lib/server/account"
import { dropAccountCopy, useKundliStore } from "@/lib/store"
import { useTr } from "@/lib/i18n"

const offline = (): AccountResult => ({ ok: false, message: "Couldn't reach the server. Please try again." })

/** The user's own birth details: add, change, open the chart, or delete. */
export function BirthSection({ account }: { account: Account }) {
  const tr = useTr()
  const router = useRouter()
  const own = account.charts?.find((c) => c.isSelf)
  const openChart = useOpenAccountChart()
  const remember = useKundliStore((s) => s.openAccountChart)
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [draft, setDraft] = useState(() => birthDraftFrom(own))
  const [result, setResult] = useState<AccountResult | null>(null)
  const [pending, start] = useTransition()
  useFocusFirstError(result)

  const edit = () => {
    setDraft(birthDraftFrom(own))
    setResult(null)
    setConfirming(false)
    setEditing(true)
  }
  const save = () => {
    const fieldErrors = { ...whenErrors(draft), ...whereErrors(draft) }
    if (Object.keys(fieldErrors).length || !draft.place) return setResult({ ok: false, fieldErrors })
    const { place, ...rest } = draft
    const { ayanamsa, nodeType, dashaYear } = account.preferences
    start(async () => {
      const r = await saveOwnBirthAction({ input: { ...rest, place, name: account.name || "Me" }, options: { ayanamsa, nodeType, dashaYear } }).catch(offline)
      setResult(r)
      if (!r.ok) return
      if (own) dropAccountCopy(own.input, own.options)
      if ("chart" in r && r.chart) remember(r.chart, account.id)
      router.refresh()
      setEditing(false)
    })
  }
  const remove = () =>
    own &&
    start(async () => {
      const r = await deleteChartAction(own.id).catch(offline)
      setResult(r)
      setConfirming(false)
      if (!r.ok) return
      dropAccountCopy(own.input, own.options)
      router.refresh()
    })

  return (
    <Panel id="birth" eyebrow="Birth details" title="Your chart" icon={<Orbit className="h-5 w-5 text-yellow-600" aria-hidden />}>
      {editing ? (
        <form
          noValidate
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <WhenFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} errors={result?.fieldErrors} />
          <WhereFields value={draft} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} errors={result?.fieldErrors} />
          <SaveBar pending={pending} result={result?.fieldErrors ? null : result} label="Save birth details" onCancel={() => setEditing(false)} />
        </form>
      ) : own ? (
        <>
          {own.summary && (
            <dl className="flex flex-wrap gap-x-9 gap-y-3">
              {[
                ["Lagna", own.summary.lagna],
                ["Moon sign", own.summary.moonSign],
                ["Nakshatra", own.summary.nakshatra],
              ].map(([term, value]) => (
                <div key={term}>
                  <dt className="text-xs text-stone-600">{tr(term)}</dt>
                  <dd className="font-playfair text-lg text-stone-900 sm:text-xl">{tr(value)}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="mt-4 text-sm text-stone-700">
            {tr("Born {name} at {time}, {place}", { name: formatBirthDate(own.input.date), time: formatBirthTime(own.input.time), place: own.input.place.name })}
          </p>
          {confirming ? (
            <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
              <p>{tr("Delete your birth details from your account? This can't be undone.")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={remove} disabled={pending} className="rounded-full bg-red-600 text-white hover:bg-red-700">
                  {pending ? tr("Deleting…") : tr("Delete")}
                </Button>
                <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending} className="rounded-full">
                  {tr("Keep them")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                disabled={pending}
                onClick={() => start(async () => openChart(own).catch(() => setResult(offline())))}
                className="rounded-full bg-yellow-500 px-6 text-gray-900 hover:bg-yellow-400"
              >
                {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {tr("Open my chart")}
              </Button>
              <Button variant="outline" onClick={edit} className="rounded-full border-yellow-200">
                {tr("Edit")}
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(true)} className="rounded-full text-red-700 hover:bg-red-50 hover:text-red-800">
                {tr("Delete")}
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <p className="max-w-prose text-sm text-stone-700">{tr("Add when and where you were born, and your own chart will be ready on every device you sign in on.")}</p>
          <Button onClick={edit} className="mt-4 rounded-full bg-yellow-500 px-6 text-gray-900 hover:bg-yellow-400">
            {tr("Add birth details")}
          </Button>
        </>
      )}
      {!editing && result && (
        <div className="mt-4">
          <FormMessage ok={result.ok}>{tr(result.message)}</FormMessage>
        </div>
      )}
    </Panel>
  )
}
