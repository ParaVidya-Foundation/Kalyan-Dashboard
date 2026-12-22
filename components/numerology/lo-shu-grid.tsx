"use client"

import { useState } from "react"
import { SQUARE, type Digit } from "@/lib/numerology/lo-shu"
import type { Report } from "@/lib/numerology/report"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { Tile } from "./lo-shu-charts"

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-stone-900"
/** The middle of a number's cell, in thirds of the square. */
const at = (n: Digit) => {
  const i = SQUARE.indexOf(n)
  return [(i % 3) * 100 + 50, Math.floor(i / 3) * 100 + 50]
}

/** The 3 × 3 square: pick a cell to read about its number, or a line to see how its three numbers connect. */
export function LoShuGrid({ report, picked, onPick }: { report: Report; picked: Digit | null; onPick: (n: Digit) => void }) {
  const tr = useTr()
  const [chosen, setChosen] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const line = report.result.planes.find((p) => p.id === (hovered ?? chosen))
  const ends = line && [at(line.numbers[0]), at(line.numbers[2])]
  // The order in which the date's digits were placed, for the entrance.
  const order = (n: Digit) => Math.max(0, report.result.placed.findIndex((p) => p.digit === n))

  return (
    <div>
      <div className="lo-shu-board relative mx-auto aspect-square w-full max-w-[30rem] rounded-3xl p-2.5 sm:p-3">
        <div role="group" aria-label={tr("Lo Shu grid")} className="grid h-full grid-cols-3 grid-rows-3 gap-2">
          {report.cells.map((c) => {
            const inLine = line?.numbers.includes(c.n)
            return (
              <button
                key={c.n}
                type="button"
                aria-pressed={picked === c.n}
                aria-label={
                  c.state === "missing" ? tr("Number {n}: missing", { n: c.n }) : c.state === "single" ? tr("Number {n}: present once", { n: c.n }) : tr("Number {n}: present {count} times", { n: c.n, count: c.count })
                }
                onClick={() => onPick(c.n)}
                className={cn(
                  "relative grid min-w-0 place-items-center rounded-2xl border transition-[background-color,border-color,opacity] duration-200",
                  FOCUS,
                  c.state === "missing" ? "border-dashed border-stone-600 bg-stone-900/40 hover:border-stone-400" : "border-amber-200/25 bg-stone-800/90 hover:border-amber-300/60",
                  c.state === "repeated" && "border-amber-300/60 bg-amber-400/15",
                  picked === c.n && "border-solid border-amber-300 ring-1 ring-amber-300",
                  line && !inLine && "opacity-60",
                )}
              >
                {c.state === "missing" ? (
                  <span aria-hidden className="font-playfair text-3xl lining-nums text-stone-500 sm:text-4xl">{c.n}</span>
                ) : (
                  <span aria-hidden style={{ animationDelay: `${order(c.n) * 90}ms` }} className={cn("lo-shu-digit font-playfair font-semibold lining-nums leading-none text-amber-100", c.count > 5 ? "text-xl sm:text-2xl" : c.count > 3 ? "text-2xl sm:text-3xl" : c.count > 2 ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl")}>
                    {String(c.n).repeat(c.count)}
                  </span>
                )}
                <span aria-hidden className={cn("absolute inset-x-1 bottom-1.5 truncate text-center text-[11px] sm:bottom-2 sm:text-xs", c.state === "missing" ? "text-stone-300" : "text-amber-200/90")}>
                  {c.state === "missing" ? tr("Missing") : c.state === "repeated" ? `×${c.count}` : ""}
                </span>
              </button>
            )
          })}
        </div>
        {ends && (
          <svg aria-hidden viewBox="0 0 300 300" className="pointer-events-none absolute inset-2.5 sm:inset-3">
            <line key={line.id} x1={ends[0][0]} y1={ends[0][1]} x2={ends[1][0]} y2={ends[1][1]} pathLength={1} className={cn("lo-shu-line", !line.complete && "lo-shu-line-open")} />
          </svg>
        )}
      </div>

      <fieldset className="mt-5">
        <legend className="text-base font-semibold text-stone-950">{tr("The eight lines")}</legend>
        <p className="mt-0.5 text-[15px] text-stone-600">{tr("Choose a line to see it on the grid.")}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {report.result.planes.map((p) => {
            const info = report.lines.find((l) => l.id === p.id)
            const on = chosen === p.id
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={on}
                onClick={() => setChosen(on ? null : p.id)}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(p.id)}
                onPointerLeave={() => setHovered(null)}
                className={cn("flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-[15px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-amber-500", on ? "border-amber-500 bg-amber-50 text-amber-950" : "border-stone-200 bg-white text-stone-800 hover:border-stone-300")}
              >
                <span lang="en" className="min-w-0 leading-tight">{info?.name}</span>
                <span className="flex shrink-0 gap-1">
                  {p.numbers.map((n) => <Tile key={n} n={n} on={p.present.includes(n)} className="size-6 rounded-md text-[13px]" />)}
                  <span className="sr-only"> {p.complete ? tr("Complete") : tr("Incomplete")}</span>
                </span>
              </button>
            )
          })}
        </div>
      </fieldset>
    </div>
  )
}
