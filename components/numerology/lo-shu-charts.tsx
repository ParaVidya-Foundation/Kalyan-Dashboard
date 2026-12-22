"use client"

import type { ReactNode } from "react"
import { areaNumbers, corner, origins, weights } from "@/lib/numerology/figures"
import { DIGITS, SQUARE, type Digit, type Reduction } from "@/lib/numerology/lo-shu"
import { showDate, type Report } from "@/lib/numerology/report"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Checked together for colour blindness and contrast on white. */
const DATE = "bg-amber-700"
const ADDED = "bg-indigo-600"

/** One number as a small tile: filled when it is in the grid, dashed when it is missing. */
export const Tile = ({ n, on, className }: { n: number; on: boolean; className?: string }) => (
  <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-sm font-semibold tabular-nums", on ? "bg-amber-100 text-amber-950" : "border border-dashed border-stone-400 text-stone-600", className)}>{n}</span>
)

function Figure({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <figure className={cn("flex min-w-0 flex-col rounded-2xl border border-stone-200 bg-white p-5 sm:p-6", className)}>
      <figcaption>
        <h3 className="text-lg font-semibold text-stone-950">{title}</h3>
        {note && <p className="mt-1 text-[15px] leading-relaxed text-stone-600">{note}</p>}
      </figcaption>
      <div className="mt-5 flex flex-1 flex-col justify-end">{children}</div>
    </figure>
  )
}

const Key = ({ items }: { items: [string, string][] }) => (
  <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-stone-700">
    {items.map(([colour, text]) => <li key={text} className="flex items-center gap-2"><span aria-hidden className={cn("size-3 rounded-[3px]", colour)} />{text}</li>)}
  </ul>
)

/** One block for each time a number stands in the grid. */
function Strength({ report }: { report: Report }) {
  const tr = useTr()
  const from = origins(report.result)
  const top = Math.max(...DIGITS.map((n) => report.result.counts[n]))
  // Few digits, tall blocks: the chart fills its space either way.
  const block = { height: `${Math.min(4.5, 13 / top)}rem` }
  return (
    <Figure title={tr("How strong each number is")} note={tr("One block for each time a number stands in your grid.")}>
      <ul className="grid grid-cols-9 gap-1.5 sm:gap-3">
        {DIGITS.map((n) => {
          const count = report.result.counts[n]
          return (
            <li key={n} className="flex min-w-0 flex-col items-center">
              <span className="sr-only">{count ? tr("Number {n}: present {count} times", { n, count }) : tr("Number {n}: missing", { n })}</span>
              <span aria-hidden className="flex w-full flex-col justify-end gap-0.5" style={{ height: `${top * (Math.min(4.5, 13 / top) + 0.125) + 1.75}rem` }}>
                <span className={cn("text-center text-sm font-semibold tabular-nums", count ? "text-stone-900" : "text-stone-500")}>{count}</span>
                {Array.from({ length: from[n].added }, (_, i) => <span key={`a${i}`} style={block} className={cn("w-full rounded-md", ADDED)} />)}
                {Array.from({ length: from[n].date }, (_, i) => <span key={`d${i}`} style={block} className={cn("w-full rounded-md", DATE)} />)}
              </span>
              <span aria-hidden className={cn("mt-1.5 w-full border-t pt-1 text-center font-playfair text-xl font-semibold lining-nums", count ? "border-stone-400 text-stone-950" : "border-dashed border-stone-300 text-stone-500")}>{n}</span>
            </li>
          )
        })}
      </ul>
      {report.method.adds.length > 0 && <Key items={[[DATE, tr("From your date of birth")], [ADDED, tr("From your Driver and Conductor")]]} />}
    </Figure>
  )
}

/** A six-sided chart: how many digits stand on each row and column. */
function Balance({ report }: { report: Report }) {
  const tr = useTr()
  const axes = weights(report)
  const top = Math.max(3, ...axes.map((a) => a.total))
  const at = (i: number, value: number) => corner(i, 6, (value / top) * 92).map((x) => x.toFixed(1)).join(",")
  return (
    <Figure title={tr("Balance of your grid")} note={tr("How many digits stand on each row and column. The further out, the more weight.")}>
      <svg viewBox="-190 -128 380 256" role="img" aria-label={axes.map((a) => `${a.name}: ${a.total}`).join(", ")} className="mx-auto w-full max-w-md">
        {[1 / 3, 2 / 3, 1].map((f) => <polygon key={f} points={axes.map((_, i) => at(i, top * f)).join(" ")} className="fill-none stroke-stone-200" />)}
        {axes.map((a, i) => { const [x, y] = corner(i, 6, 92); return <line key={a.id} x2={x} y2={y} className="stroke-stone-200" /> })}
        <polygon points={axes.map((a, i) => at(i, a.total)).join(" ")} className="fill-amber-500/25 stroke-amber-700" strokeWidth={2} strokeLinejoin="round" />
        {axes.map((a, i) => {
          const [px, py] = corner(i, 6, (a.total / top) * 92)
          const [x, y] = corner(i, 6, 106)
          return (
            <g key={a.id}>
              <circle cx={px} cy={py} r={4} className="fill-amber-700 stroke-white" strokeWidth={2} />
              <text x={x} y={y + (i === 0 ? -2 : i === 3 ? 10 : 4)} textAnchor={i % 3 === 0 ? "middle" : i < 3 ? "start" : "end"} className="fill-stone-700 text-[12px]" lang="en">
                {a.name} <tspan className="fill-stone-950 font-semibold">{a.total}</tspan>
              </text>
            </g>
          )
        })}
      </svg>
    </Figure>
  )
}

function Areas({ report }: { report: Report }) {
  const tr = useTr()
  return (
    <Figure title={tr("Numbers behind each part of life")} note={tr("The tradition reads certain numbers for each area. Filled ones are in your grid.")}>
      <ul className="space-y-4">
        {areaNumbers(report).map((a) => {
          const have = a.numbers.filter((x) => x.count).length
          return (
            <li key={a.id}>
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <a href={`#report-${a.id}`} lang="en" className="min-w-0 rounded font-medium text-stone-900 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-amber-500">{a.title}</a>
                <span className="shrink-0 tabular-nums text-stone-700">{tr("{n} of {total}", { n: have, total: a.numbers.length })}</span>
              </div>
              <div aria-hidden className="mt-1.5 flex gap-1">
                {a.numbers.map((x) => <span key={x.n} className={cn("grid h-7 min-w-0 flex-1 place-items-center rounded-md text-sm font-semibold tabular-nums", x.count ? "bg-amber-700 text-white" : "border border-dashed border-stone-300 text-stone-600")}>{x.n}</span>)}
              </div>
            </li>
          )
        })}
      </ul>
    </Figure>
  )
}

function MiniGrid({ title, counts }: { title: string; counts: (n: Digit) => { date: number; added: number } }) {
  const tr = useTr()
  const filled = DIGITS.filter((n) => counts(n).date + counts(n).added)
  return (
    <div className="min-w-0">
      <div role="img" aria-label={`${title}: ${filled.join(", ")}`} className="grid aspect-square grid-cols-3 gap-1">
        {SQUARE.map((n) => {
          const c = counts(n)
          return (
            <span key={n} className={cn("grid min-w-0 place-items-center rounded-lg font-playfair text-base font-semibold lining-nums sm:text-xl", c.date + c.added ? "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-300" : "border border-dashed border-stone-300 text-transparent")}>
              <span>{String(n).repeat(c.date)}<span className="text-indigo-600">{String(n).repeat(c.added)}</span></span>
            </span>
          )
        })}
      </div>
      <p className="mt-2.5 text-sm font-medium text-stone-900">{title}</p>
      <p className="text-sm text-stone-600">{tr("{n} of {total} numbers", { n: filled.length, total: 9 })}</p>
    </div>
  )
}

/** The two usual ways to fill the square, beside each other. */
function BothWays({ report }: { report: Report }) {
  const tr = useTr()
  const from = origins(report.result)
  return (
    <Figure title={tr("Both methods in one report")} note={tr("Some schools use only the date, others add the Driver and Conductor. Your report uses the fuller grid and marks what was added.")}>
      <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-5 sm:gap-8">
        <MiniGrid title={tr("Date of birth alone")} counts={(n) => ({ date: from[n].date, added: 0 })} />
        <MiniGrid title={tr("With Driver and Conductor")} counts={(n) => from[n]} />
      </div>
    </Figure>
  )
}

export function Charts({ report }: { report: Report }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Strength report={report} />
      <Balance report={report} />
      <Areas report={report} />
      {report.method.adds.length > 0 && <BothWays report={report} />}
    </div>
  )
}

function Sum({ label, value, tone }: { label: string; value: Reduction; tone: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[15px] font-medium text-stone-900">{label}</dt>
      <dd className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2 text-lg tabular-nums text-stone-700">
        {value.steps.map((s, i) => s.terms.length > 1 && <span key={i} className="flex flex-wrap items-center gap-x-2">{i > 0 && <span aria-hidden className="text-stone-400">→</span>}{s.terms.join(" + ")} <span className="text-stone-500">=</span> {s.sum > 9 && <strong className="font-semibold text-stone-900">{s.sum}</strong>}</span>)}
        <strong className={cn("grid size-10 place-items-center rounded-xl font-playfair text-xl lining-nums text-white", tone)}>{value.result}</strong>
      </dd>
    </div>
  )
}

/** From the date to the three results, step by step. Not shown when a shared report leaves the date out. */
export function Working({ report }: { report: Report }) {
  const tr = useTr()
  const r = report.result
  if (!r.date) return null
  return (
    <dl className="grid gap-x-14 gap-y-7 md:grid-cols-2 xl:grid-cols-[auto_auto_1fr]">
      <div className="min-w-0">
        <dt className="text-[15px] font-medium text-stone-900">{tr("Digits of {date}, without zeros", { date: showDate(r.date) })}</dt>
        <dd className="mt-2 flex flex-wrap gap-1.5">{r.placed.filter((p) => p.from === "date").map((p, i) => <Tile key={i} n={p.digit} on className="size-10 rounded-xl font-playfair text-xl lining-nums" />)}</dd>
      </div>
      <Sum label={tr("Driver (Mulank): the day")} value={r.driver} tone={ADDED} />
      <Sum label={tr("Conductor (Bhagyank): the whole date")} value={r.conductor} tone={ADDED} />
    </dl>
  )
}
