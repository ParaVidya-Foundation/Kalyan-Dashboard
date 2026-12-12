"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAccountCharts, useOpenAccountChart } from "@/lib/account-charts"
import type { AccountChart } from "@/lib/account/details"
import type { BirthInput } from "@/lib/astro/types"
import { cn } from "@/lib/utils"
import { formatBirthDate, formatBirthTime } from "@/lib/format-birth"
import { birthKey, chartKey, useCurrentChart, useKundliStore } from "@/lib/store"

/** Every kundli saved in this browser, most recently used first, then those in the user's account. Choosing one opens it. */
export function PreviousKundli({ className, listClassName = "max-h-64" }: { className?: string; listClassName?: string }) {
  const router = useRouter()
  const { chart: current, ready } = useCurrentChart()
  const saved = useKundliStore((s) => s.savedCharts)
  const open = useKundliStore((s) => s.setCurrentKundli)
  const account = useAccountCharts()
  const openAccount = useOpenAccountChart()
  const [opening, setOpening] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  if (!ready) return null

  const here = new Set(saved.map((s) => chartKey(s.chart)))
  const elsewhere = account.filter((c) => !here.has(birthKey(c.input, c.options)))
  const openFromAccount = async (item: AccountChart) => {
    setOpening(item.id)
    setFailed(false)
    await openAccount(item).catch(() => setFailed(true))
    setOpening(null)
  }

  return (
    <section aria-label="Previous Kundli" className={cn("rounded-3xl border border-gray-300 bg-white p-3 shadow-[0_8px_30px_rgba(0,0,0,0.04)]", className)}>
      <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
        <h2 className="text-lg font-medium text-gray-900">Previous Kundli</h2>
        {saved.length > 0 && (
          <Link href="/KundliCloud" className="text-xs font-medium text-gray-600 hover:text-gray-900 hover:underline">
            Manage
          </Link>
        )}
      </div>
      {saved.length + elsewhere.length === 0 ? (
        <p className="rounded-2xl bg-gray-100 px-4 py-5 text-sm text-gray-600">
          Kundlis you generate are kept here.{" "}
          <Link href="/" className="font-medium text-gray-900 underline">
            Generate one
          </Link>
        </p>
      ) : (
        <ul className={cn("divide-y divide-gray-400/60 overflow-y-auto overscroll-contain rounded-2xl bg-[#e0e0e0]", listClassName)}>
          {saved.map(({ id, chart }) => {
            const active = chart === current
            return (
              <li key={id}>
                <button
                  onClick={() => {
                    if (!active) open(chart)
                    router.push("/dashboard")
                  }}
                  aria-current={active ? "true" : undefined}
                  className={cn("w-full px-4 py-2.5 text-left transition hover:bg-black/5 focus-visible:bg-black/10 focus-visible:outline-none", active && "bg-[#ecfb8f]/60")}
                >
                  <Details input={chart.input} />
                </button>
              </li>
            )
          })}
          {elsewhere.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => void openFromAccount(item)}
                disabled={opening !== null}
                aria-busy={opening === item.id}
                className="w-full px-4 py-2.5 text-left transition hover:bg-black/5 focus-visible:bg-black/10 focus-visible:outline-none disabled:opacity-60"
              >
                <Details input={item.input} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {failed && (
        <p role="alert" className="px-1 pt-2 text-xs text-red-700">
          That kundli couldn&apos;t be opened. Please try again.
        </p>
      )}
    </section>
  )
}

function Details({ input: { name, date, time, place } }: { input: BirthInput }) {
  return (
    <>
      <span className="block truncate text-[15px] font-medium text-gray-900">{name}</span>
      <span className="mt-0.5 grid grid-cols-[auto_auto_minmax(0,1fr)] gap-x-4 text-xs text-gray-800">
        <span>{formatBirthDate(date)}</span>
        <span>{formatBirthTime(time)}</span>
        <span className="truncate" title={place.name}>
          {place.name.split(",")[0]}
        </span>
      </span>
    </>
  )
}
