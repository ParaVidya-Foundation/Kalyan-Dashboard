"use client"

import { useState } from "react"
import { passedTest, percentOf, stageById, type Attempt } from "@/lib/education/course"
import { dateTime, useLocale, useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** The latest tests, oldest first, as columns of 0 to 100 percent. The table below holds the same numbers. */
export function ScoreChart({ attempts }: { attempts: Attempt[] }) {
  const tr = useTr()
  useLocale()
  const [at, setAt] = useState<number | null>(null)
  const items = attempts.slice(0, 16).reverse()
  const pass = Math.round((items[0].pass / items[0].max) * 100)
  const shown = items[at ?? items.length - 1]
  return (
    <figure className="rounded-2xl border border-stone-200 bg-white p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span className="font-semibold text-stone-900">{tr("Score in percent, latest tests")}</span>
        <span aria-live="polite" className="text-stone-700"><b className="tabular-nums text-stone-900">{percentOf(shown)}%</b> {tr(stageById(shown.stage)?.title)}, {dateTime("en-IN", { day: "numeric", month: "short" }).format(new Date(shown.at))}, {passedTest(shown) ? tr("Passed") : tr("Not passed")}</span>
      </figcaption>
      <div className="relative ml-8 mt-6 h-40" onMouseLeave={() => setAt(null)}>
        {[0, 50, 100].map((v) => <div key={v} className="absolute inset-x-0 border-t border-stone-200" style={{ bottom: `${v}%` }}><span className="absolute -left-8 -top-2 w-6 text-right text-xs tabular-nums text-stone-600">{v}</span></div>)}
        <ol className="absolute inset-0 flex items-end gap-0.5">
          {items.map((a, i) => (
            <li key={a.id} className="h-full min-w-0 max-w-12 flex-1">
              <button type="button" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} onClick={() => setAt(i)} aria-label={`${tr(stageById(a.stage)?.title)}: ${percentOf(a)}%`} className="flex size-full items-end justify-center rounded outline-none focus-visible:ring-2 focus-visible:ring-stone-900">
                <span className={cn("block w-full max-w-6 rounded-t bg-amber-700 transition-opacity", at !== null && at !== i && "opacity-40")} style={{ height: `max(${percentOf(a)}%, 2px)` }} />
              </button>
            </li>
          ))}
        </ol>
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-stone-700" style={{ bottom: `${pass}%` }}><span className="absolute right-0 top-0.5 rounded bg-white px-1 text-xs text-stone-700">{tr("Pass mark")}</span></div>
      </div>
    </figure>
  )
}
