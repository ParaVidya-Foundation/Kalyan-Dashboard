"use client"

import Link from "next/link"
import { ArrowUpRight, MessageCircle } from "lucide-react"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import { useAssistantStore } from "@/lib/assistant-store"
import { chartLabel } from "@/lib/astro/chart-reading"
import type { BirthChart } from "@/lib/astro/types"
import { useTr } from "@/lib/i18n"
import { ModuleGrid } from "./module-grid"

const MAIN = [
  { division: 1, title: "D1 · Rashi (Birth Chart)" },
  { division: 9, title: "D9 · Navamsa" },
] as const

const TOOLS = ["/charts/d1", "/charts/planets", "/charts/houses", "/charts/aspects", "/charts/yogas"]

/** The two charts read first, drawn large. The chart opens its page; the line below it asks the chat. */
export function ChartSection({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const askAbout = useAssistantStore((s) => s.askAbout)
  return (
    <div className="space-y-8 @container">
      <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-2 @4xl:gap-6">
        {MAIN.map(({ division, title }) => (
          <div
            key={division}
            className="reveal flex flex-col items-center rounded-2xl border border-gray-200/80 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] duration-300 hover:border-amber-300 hover:shadow-[0_16px_40px_-18px_rgba(180,83,9,0.3)] @4xl:p-5"
          >
            <Link href={`/charts/d${division}`} className="group block w-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-4">
              <span className="mb-3 flex items-center justify-between gap-3 px-1 text-base font-semibold text-gray-900">
                {tr(title)}
                <ArrowUpRight aria-hidden className="h-5 w-5 shrink-0 text-gray-400 transition duration-300 group-hover:text-amber-600 motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
              </span>
              <span className="flex justify-center transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.012]">
                <ChartDiagram chart={chart} division={division} />
              </span>
            </Link>
            <button
              type="button"
              onClick={() => askAbout(chart, division)}
              aria-label={tr("Ask about your {division} chart", { division: chartLabel(division) })}
              className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-gray-600 transition hover:text-gray-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              {tr("Ask about this chart")}
            </button>
          </div>
        ))}
      </div>
      <ModuleGrid hrefs={TOOLS} />
    </div>
  )
}
