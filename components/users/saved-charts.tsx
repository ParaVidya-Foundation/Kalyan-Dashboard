"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { CloudUpload, FolderOpen, Trash2 } from "lucide-react"
import { Panel } from "@/components/account/parts"
import { TermsNote } from "@/components/account/profile-fields"
import { FormMessage } from "@/components/auth/form-parts"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import type { AccountResult } from "@/lib/account/actions"
import type { AccountChart } from "@/lib/account/details"
import { deleteChartAction, saveChartAction } from "@/lib/account/profile-actions"
import { useOpenAccountChart } from "@/lib/account-charts"
import type { BirthInput } from "@/lib/astro/types"
import { formatBirthDate, formatBirthTime } from "@/lib/format-birth"
import type { Account } from "@/lib/server/account"
import { birthKey, chartKey, dropAccountCopy, useKundliStore, useStoreHydrated } from "@/lib/store"
import { useTr } from "@/lib/i18n"

const offline = (): AccountResult => ({ ok: false, message: "Couldn't reach the server. Please try again." })

/** Charts kept in the account, and those that are only in this browser with the choice to save them. */
export function SavedCharts({ account }: { account: Account }) {
  const tr = useTr()
  const router = useRouter()
  const ready = useStoreHydrated()
  const local = useKundliStore((s) => s.savedCharts)
  const openLocal = useKundliStore((s) => s.setCurrentKundli)
  const openAccount = useOpenAccountChart()
  const [result, setResult] = useState<AccountResult | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [pending, start] = useTransition()

  const stored = account.charts ?? []
  const storedKeys = new Set(stored.map((c) => birthKey(c.input, c.options)))
  const browserOnly = local.filter((s) => !s.accountId && !storedKeys.has(chartKey(s.chart)))

  const run = (action: () => Promise<AccountResult>, after?: () => void) =>
    start(async () => {
      setResult(null)
      const r = await action().catch(offline)
      setResult(r)
      if (!r.ok) return
      after?.()
      router.refresh()
    })
  const remove = (c: AccountChart) =>
    run(
      () => deleteChartAction(c.id),
      () => {
        dropAccountCopy(c.input, c.options)
        setDeleting(null)
      },
    )

  return (
    <Panel eyebrow="Saved birth charts" title="Your kundlis" icon={<FolderOpen className="h-5 w-5 text-yellow-600" aria-hidden />}>
      {result && (
        <div className="mb-4">
          <FormMessage ok={result.ok}>{tr(result.message)}</FormMessage>
        </div>
      )}

      <h3 className="text-sm font-medium text-stone-900">{tr("In your account")}</h3>
      {stored.length === 0 ? (
        <p className="mt-2 text-sm text-stone-600">{tr("Nothing saved yet. Charts you save here open on any device you sign in on.")}</p>
      ) : (
        <ul className="mt-2 divide-y divide-stone-200">
          {stored.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-3">
              <Row input={c.input} badge={c.isSelf ? "You" : undefined} />
              {deleting === c.id ? (
                <span className="flex shrink-0 items-center gap-1">
                  <Button size="sm" disabled={pending} onClick={() => remove(c)} className="rounded-full bg-red-600 text-white hover:bg-red-700">
                    {tr("Delete")}
                  </Button>
                  <Button size="sm" variant="ghost" disabled={pending} onClick={() => setDeleting(null)} className="rounded-full">
                    {tr("Keep")}
                  </Button>
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => start(async () => openAccount(c).catch(() => setResult(offline())))}
                    className="rounded-full border-yellow-200"
                    aria-label={tr("Open {name}", { name: c.input.name })}
                  >
                    {tr("Open")}
                  </Button>
                  <Button size="icon" variant="ghost" disabled={pending} onClick={() => setDeleting(c.id)} className="rounded-full text-stone-500 hover:bg-red-50 hover:text-red-700" aria-label={tr("Delete {name}", { name: c.input.name })}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 text-sm font-medium text-stone-900">{tr("Only in this browser")}</h3>
      {!ready ? (
        <Skeleton className="mt-3 h-12 w-full rounded-xl" />
      ) : browserOnly.length === 0 ? (
        <p className="mt-2 text-sm text-stone-600">
          {local.length ? tr("Everything here is in your account too.") : tr("Kundlis you generate appear here.")}{" "}
          <Link href="/" className="font-medium text-stone-900 underline underline-offset-2">
            {tr("New kundli")}
          </Link>
        </p>
      ) : (
        <>
          <TermsNote className="mt-2" />
          <ul className="mt-2 max-h-96 divide-y divide-stone-200 overflow-y-auto">
            {browserOnly.map(({ id, chart }) => (
              <li key={id} className="flex items-center gap-3 py-3">
                <Row input={chart.input} />
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0 rounded-full border-yellow-200"
                  aria-label={tr("Open {name}", { name: chart.input.name })}
                  onClick={() => {
                    openLocal(chart)
                    router.push("/dashboard")
                  }}
                >
                  {tr("Open")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={pending}
                  className="shrink-0 rounded-full text-stone-700"
                  aria-label={tr("Save {name} to your account", { name: chart.input.name })}
                  onClick={() =>
                    run(() =>
                      saveChartAction(
                        { input: chart.input, options: { ayanamsa: chart.meta.ayanamsa, nodeType: chart.meta.nodeType, dashaYear: chart.meta.dashaYear, sunrise: chart.meta.sunrise } },
                      ),
                    )
                  }
                >
                  <CloudUpload className="h-4 w-4" aria-hidden />
                  {tr("Save")}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  )
}

function Row({ input, badge }: { input: BirthInput; badge?: string }) {
  const tr = useTr()
  return (
    <div className="min-w-0 flex-1">
      <p className="flex items-center gap-2 text-[15px] font-medium text-stone-900">
        <span className="truncate">{input.name}</span>
        {badge && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">{tr(badge)}</span>}
      </p>
      <p className="truncate text-xs text-stone-600">
        {formatBirthDate(input.date)}, {formatBirthTime(input.time)}, {input.place.name.split(",")[0]}
      </p>
    </div>
  )
}
