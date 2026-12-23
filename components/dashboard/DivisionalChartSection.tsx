"use client"

import Link from "next/link"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import type { BirthChart } from "@/lib/astro/types"
import { VARGA_DIVISIONS, VARGA_NAMES } from "@/lib/astro/varga"
import { useTr } from "@/lib/i18n"

/** Every chart the engine works out, drawn from this Kundli. Each opens its own page. */
export function DivisionalChartSection({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  return (
    <div className="@container">
      <ul className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @2xl:gap-4 @[52rem]:grid-cols-4">
        {VARGA_DIVISIONS.map((d) => (
          <li key={d} className="reveal">
            <Link
              href={`/charts/d${d}`}
              className="group flex h-full flex-col rounded-2xl border border-gray-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition duration-300 ease-out hover:border-amber-300 hover:shadow-[0_12px_28px_-12px_rgba(180,83,9,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 motion-safe:hover:-translate-y-1 @2xl:p-3.5"
            >
              <span className="flex min-w-0 flex-col items-start gap-1 @2xl:flex-row @2xl:items-center @2xl:gap-2">
                <span className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-bold tabular-nums text-amber-800 ring-1 ring-inset ring-amber-200/70 transition duration-300 group-hover:bg-amber-500 group-hover:text-white group-hover:ring-amber-500">D{d}</span>
                <span className="max-w-full truncate text-sm font-semibold text-gray-900">{tr(VARGA_NAMES[d].name)}</span>
              </span>
              <span className="mb-2 mt-1 truncate text-xs text-gray-600">{tr(VARGA_NAMES[d].signifies)}</span>
              <span className="mt-auto block">
                <ChartDiagram chart={chart} division={d} compact />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
