"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { Calendar, Clock, MapPin, Orbit } from "lucide-react"
import { Term } from "@/components/education/library/term"
import { Button } from "@/components/ui/button"
import type { BirthChart } from "@/lib/astro/types"
import { formatOffsetPrecise } from "@/lib/astro/time"
import { useCurrentChart } from "@/lib/store"
import { dateTime, useTr } from "@/lib/i18n"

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

/** 23.916 → 23°54′58″ */
const dms = (deg: number) => {
  const total = Math.round(deg * 3600)
  return `${Math.floor(total / 3600)}°${String(Math.floor((total % 3600) / 60)).padStart(2, "0")}′${String(total % 60).padStart(2, "0")}″`
}

function Detail({ icon: Icon, label, children, sub }: { icon: typeof Calendar; label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-2.5">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-white text-amber-700 shadow-[0_1px_2px_rgba(120,53,15,0.08)] ring-1 ring-amber-200/70" aria-hidden>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-stone-500">{label}</p>
        <p className="break-words text-sm font-semibold text-stone-900">{children}</p>
        {sub && <p className="break-words text-xs text-stone-500">{sub}</p>}
      </div>
    </div>
  )
}

/** Whose chart this is, when and where they were born, and the ayanamsa it was cast with. */
export function BirthSummary({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const i = chart.input
  const [y, mo, d] = i.date.split("-").map(Number)
  const [h, mi] = i.time.split(":").map(Number)
  const date = Number.isFinite(y + mo + d) ? dateTime("en-IN", { day: "numeric", month: "long", year: "numeric", weekday: "short", timeZone: "UTC" }).format(Date.UTC(y, mo - 1, d)) : i.date
  const time = Number.isFinite(h + mi) ? dateTime("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(Date.UTC(2000, 0, 1, h, mi)) : i.time
  const [town, ...rest] = i.place.name.split(",")
  return (
    <>
      <section aria-label={tr("Birth details")} className="@container overflow-hidden rounded-2xl border border-amber-200/70 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/60">
        <div className="flex flex-col gap-4 p-4 @lg:p-5 @5xl:flex-row @5xl:items-center @5xl:gap-6">
          <div className="flex min-w-0 items-center gap-3 @5xl:w-52 @5xl:shrink-0">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-lg font-semibold text-white shadow-sm" aria-hidden>
              {(i.name.trim()[0] ?? "?").toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-stone-900">{i.name}</p>
              <p className="text-xs text-stone-500">{tr("Birth details")}</p>
            </div>
          </div>
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-5 gap-y-3 border-t border-amber-200/70 pt-4 @md:grid-cols-2 @3xl:grid-cols-4 @5xl:border-l @5xl:border-t-0 @5xl:pl-6 @5xl:pt-0">
            <Detail icon={Calendar} label={tr("Date")}>{date}</Detail>
            <Detail icon={Clock} label={tr("Time")} sub={tr(formatOffsetPrecise(chart.meta.utcOffsetMinutes))}>{time}</Detail>
            <Detail icon={MapPin} label={tr("Place")} sub={rest.join(",").trim() || undefined}>{town.trim()}</Detail>
            <Detail icon={Orbit} label={tr("Ayanamsa")} sub={tr(chart.meta.ayanamsaName)}>
              <Term slug="ayanamsa" quiet>{dms(chart.meta.ayanamsaValue)}</Term>
            </Detail>
          </div>
        </div>
      </section>
      {chart.meta.warnings?.map((w) => (
        <p key={w.code} role="note" className="rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-xs text-yellow-900">
          {tr(w.message)}
        </p>
      ))}
    </>
  )
}
