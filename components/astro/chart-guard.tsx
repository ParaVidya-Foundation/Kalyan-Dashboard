"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import type { BirthChart } from "@/lib/astro/types"
import { formatOffsetPrecise } from "@/lib/astro/time"
import { useCurrentChart } from "@/lib/store"
import { useTr } from "@/lib/i18n"

export function ChartLoading() {
  return (
    <div className="flex min-h-[240px] items-center justify-center" aria-busy="true">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-yellow-300 border-t-yellow-600" />
    </div>
  )
}

export function NoChartState({ message = "Generate your Kundli to see this calculation." }: { message?: string }) {
  const tr = useTr()
  return (
    <div className="rounded-2xl border border-yellow-100 bg-yellow-50/40 p-8 text-center">
      <h2 className="text-lg font-semibold text-gray-900">{tr("No Kundli yet")}</h2>
      <p className="mt-2 text-sm text-gray-600">{tr(message)}</p>
      <Link href="/" className="mt-5 inline-block">
        <Button className="bg-gradient-to-r from-yellow-400 to-yellow-600 text-white hover:from-yellow-500 hover:to-yellow-700">{tr("Generate Kundli")}</Button>
      </Link>
    </div>
  )
}

/** Renders children with the current chart, or a loading / empty state. */
export function WithChart({ children, emptyMessage }: { children: (chart: BirthChart) => ReactNode; emptyMessage?: string }) {
  const { chart, ready } = useCurrentChart()
  if (!ready) return <ChartLoading />
  if (!chart) return <NoChartState message={emptyMessage} />
  return <>{children(chart)}</>
}

export function BirthSummary({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const i = chart.input
  return (
    <>
      <p className="text-sm text-gray-600">
        <span className="font-medium text-gray-900">{i.name}</span> · {i.date} {i.time} ({tr(formatOffsetPrecise(chart.meta.utcOffsetMinutes))}) · {i.place.name} ·{" "}
        {tr(chart.meta.ayanamsaName)} {chart.meta.ayanamsaValue.toFixed(4)}°
      </p>
      {chart.meta.warnings?.map((w) => (
        <p key={w.code} role="note" className="rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
          {tr(w.message)}
        </p>
      ))}
    </>
  )
}
