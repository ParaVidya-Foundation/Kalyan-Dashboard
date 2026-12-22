"use client"

import Image from "next/image"
import { useState, type ReactNode } from "react"
import { areaNumbers } from "@/lib/numerology/figures"
import type { Digit } from "@/lib/numerology/lo-shu"
import { showDate, type Block, type Fact, type Report, type Section } from "@/lib/numerology/report"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { Charts, Tile, Working } from "./lo-shu-charts"
import { LoShuGrid } from "./lo-shu-grid"

const CARD = "rounded-3xl border border-stone-200 bg-white"
const TITLE = "font-playfair text-[1.75rem] font-semibold leading-tight text-stone-950 sm:text-[2rem]"

/** The numbers a passage is about, drawn instead of described. */
function Numbers({ facts }: { facts: Fact[] }) {
  const line = facts.find((f) => f.kind === "line")
  const own = facts.find((f) => f.kind === "count")
  if (own) return <Tile n={own.n} on={own.count > 0} className="size-11 rounded-xl font-playfair text-2xl lining-nums" />
  if (line?.kind === "line") return <span className="flex gap-1">{line.numbers.map((n) => <Tile key={n} n={n} on={!line.missing.includes(n)} />)}</span>
  return null
}

function Passage({ block, boxed, numbers }: { block: Block; boxed?: boolean; numbers?: boolean }) {
  return (
    <article className={cn("min-w-0 break-inside-avoid", boxed && "rounded-2xl bg-stone-50 p-5 sm:p-6")}>
      {(block.title || numbers) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {numbers && <Numbers facts={block.because} />}
          <h3 lang="en" className="min-w-0 text-lg font-semibold leading-snug text-stone-950">{block.title}</h3>
        </div>
      )}
      <div lang="en" className="mt-2.5 max-w-[68ch] space-y-3 text-base leading-7 text-stone-700">
        {block.paras.map((p, i) => <p key={i}>{p}</p>)}
        {block.points?.map((g, i) => (
          <div key={i}>
            {g.label && <p className="font-semibold text-stone-900">{g.label}</p>}
            {g.items.length === 1 && g.label ? <p>{g.items[0]}</p> : <ul className="mt-1 list-disc space-y-1.5 pl-5 marker:text-amber-600">{g.items.map((x) => <li key={x}>{x}</li>)}</ul>}
          </div>
        ))}
      </div>
    </article>
  )
}

function Part({ section, numbers }: { section: Section; numbers?: { n: Digit; count: number }[] }) {
  const about = ["missing", "repeated", "lines"].includes(section.id)
  return (
    <section id={`report-${section.id}`} aria-labelledby={`report-${section.id}-title`} className={cn(CARD, "scroll-mt-[calc(var(--header-h,64px)+1rem)] p-5 sm:p-8 lg:p-10")}>
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <h2 id={`report-${section.id}-title`} lang="en" className={TITLE}>{section.title}</h2>
        {numbers && <div aria-hidden className="flex flex-wrap gap-1 pt-1">{numbers.map((x) => <Tile key={x.n} n={x.n} on={x.count > 0} />)}</div>}
      </div>
      {section.intro && <p lang="en" className="mt-2 max-w-[68ch] text-base leading-7 text-stone-600">{section.intro}</p>}
      {section.blocks.length > 0 && <div className={cn("mt-7 grid gap-4 sm:gap-5", section.blocks.length > 1 && "lg:grid-cols-2")}>{section.blocks.map((b) => <Passage key={b.id} block={b} boxed numbers={about} />)}</div>}
    </section>
  )
}

function Key({ label, value, note, strong }: { label: string; value: ReactNode; note?: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col rounded-2xl p-4 sm:p-5", strong ? "bg-stone-900 text-white" : "bg-white/80 text-stone-950 ring-1 ring-inset ring-amber-900/10")}>
      <dt className={cn("text-sm", strong ? "text-stone-200" : "text-stone-600")}>{label}</dt>
      <dd className={cn("mt-1 break-words font-playfair font-semibold lining-nums leading-tight", strong ? "text-4xl text-amber-300 sm:text-5xl" : "text-2xl sm:text-3xl")}>{value}</dd>
      {note && <dd className={cn("mt-1 text-sm", strong ? "text-stone-300" : "text-stone-600")}>{note}</dd>}
    </div>
  )
}

/** The whole report. `actions` are the buttons the reader gets; a shared page has none. */
export function LoShuReport({ report, name, heading: Heading = "h2", actions }: { report: Report; name?: string; heading?: "h1" | "h2"; actions?: ReactNode }) {
  const tr = useTr()
  const { result: r, cells, sections } = report
  const [picked, setPicked] = useState<Digit | null>(null)
  const cell = cells.find((c) => c.n === (picked ?? r.repeated[0] ?? r.driver.result)) ?? cells[0]
  const compound = (x: typeof r.conductor) => (x.compound > 9 ? tr("Compound number {n}", { n: x.compound }) : undefined)
  const areas = areaNumbers(report)
  const short = sections.find((s) => s.id === "synthesis")?.blocks.find((b) => b.id === "closing")?.paras[0]

  return (
    <div className="lo-shu-report space-y-5 font-inter sm:space-y-6">
      <header className="overflow-hidden rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-100 via-amber-50 to-white p-5 sm:p-8 lg:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="flex items-center gap-3 text-base font-semibold text-stone-900"><Image src="/Logo/Logo.svg" alt="" width={48} height={48} className="size-12" />{tr("Kalyan")}</p>
          {actions}
        </div>
        <Heading className="mt-7 break-words font-playfair text-4xl font-semibold leading-tight text-stone-950 outline-none sm:text-5xl">{tr("Your Lo Shu Grid")}</Heading>
        {(name || r.date) && <p className="mt-2 break-words text-lg text-stone-700">{[name, r.date && showDate(r.date)].filter(Boolean).join(" · ")}</p>}
        {short && <p lang="en" className="mt-4 max-w-[62ch] text-lg leading-8 text-stone-800">{short}</p>}
        <dl className="mt-7 grid grid-cols-2 gap-3 lg:grid-cols-5">
          <Key strong label={tr("Driver (Mulank)")} value={r.driver.result} note={compound(r.driver)} />
          <Key strong label={tr("Conductor (Bhagyank)")} value={r.conductor.result} note={compound(r.conductor)} />
          <Key label={tr("Numbers present")} value={r.present.join(" ")} />
          <Key label={tr("Numbers missing")} value={r.missing.join(" ") || tr("None")} />
          <div className="max-lg:col-span-2 [&>*]:h-full"><Key label={tr("Repeated numbers")} value={r.repeated.map((n) => `${n}×${r.counts[n]}`).join(", ") || tr("None")} /></div>
        </dl>
      </header>

      <div className="grid items-start gap-5 sm:gap-6 lg:grid-cols-2">
        <div className={cn(CARD, "p-5 sm:p-8 lg:sticky lg:top-[calc(var(--header-h,64px)+1.25rem)]")}>
          <LoShuGrid report={report} picked={cell.n} onPick={setPicked} />
        </div>
        <section aria-live="polite" aria-labelledby="lo-shu-cell" className={cn(CARD, "p-5 sm:p-8")}>
          <div className="flex items-center gap-4">
            <Tile n={cell.n} on={cell.count > 0} className="size-14 rounded-2xl font-playfair text-3xl lining-nums" />
            <div className="min-w-0">
              <h2 id="lo-shu-cell" lang="en" className="font-playfair text-2xl font-semibold leading-tight text-stone-950">{cell.name}</h2>
              <p className="mt-0.5 text-[15px] text-stone-600">{cell.count === 0 ? tr("Missing") : cell.count === 1 ? tr("Appears once") : tr("Appears {count} times", { count: cell.count })}</p>
            </div>
          </div>
          <p lang="en" className="mt-4 max-w-[68ch] text-base leading-7 text-stone-700">{cell.position}</p>
          <div className="mt-6 space-y-6 divide-y divide-stone-200 [&>*+*]:pt-6">{cell.blocks.map((b) => <Passage key={b.id} block={b} />)}</div>
        </section>
      </div>

      <section aria-labelledby="lo-shu-charts">
        <h2 id="lo-shu-charts" className={cn(TITLE, "mb-4 mt-4")}>{tr("Your grid in charts")}</h2>
        <Charts report={report} />
      </section>

      {r.date && (
        <section aria-labelledby="lo-shu-working" className={cn(CARD, "p-5 sm:p-8 lg:p-10")}>
          <h2 id="lo-shu-working" className={TITLE}>{tr("How this was calculated")}</h2>
          <div className="mt-6"><Working report={report} /></div>
        </section>
      )}

      <nav aria-label={tr("Parts of the report")} className="no-print -mx-1 flex gap-2 overflow-x-auto px-1 py-1 sm:flex-wrap">
        {sections.map((s) => (
          <a key={s.id} lang="en" href={`#report-${s.id}`} className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-stone-300 bg-white px-4 text-[15px] text-stone-800 outline-none transition-colors hover:border-stone-500 hover:text-stone-950 focus-visible:ring-2 focus-visible:ring-amber-500">{s.title}</a>
        ))}
      </nav>

      {sections.map((s) => <Part key={s.id} section={s} numbers={areas.find((a) => a.id === s.id)?.numbers} />)}

      <p className="px-1 text-sm leading-relaxed text-stone-600">{tr("Numerology is a tradition and not a science. Use this report for reflection, and not for decisions about health, money or marriage.")}</p>
    </div>
  )
}
