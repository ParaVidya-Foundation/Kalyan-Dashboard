"use client"

import { useState, type ReactNode } from "react"
import type { Digit, Reduction } from "@/lib/numerology/lo-shu"
import { showDate, type Block, type Fact, type Report } from "@/lib/numerology/report"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { LoShuGrid } from "./lo-shu-grid"

const CARD = "rounded-2xl border border-stone-200 bg-white"

/** The results a statement rests on. */
function Because({ facts }: { facts: Fact[] }) {
  const tr = useTr()
  if (!facts.length) return null
  const text = (f: Fact) =>
    f.kind === "driver" ? tr("Driver {n}", { n: f.n })
    : f.kind === "conductor" ? tr("Conductor {n}", { n: f.n })
    : f.kind === "line" ? `${f.name} ${f.numbers.join("-")}: ${f.missing.length ? tr("missing {list}", { list: f.missing.join(", ") }) : tr("complete")}`
    : f.count ? `${f.n} ×${f.count}` : tr("{n} missing", { n: f.n })
  return (
    <p className="mt-3 text-[13px] leading-relaxed text-stone-600">
      <span className="font-medium text-stone-700">{tr("Based on:")}</span> {[...new Set(facts.map(text))].join(" · ")}
    </p>
  )
}

function Passage({ block, level = 3 }: { block: Block; level?: 3 | 4 }) {
  const Title = `h${level}` as "h3" | "h4"
  return (
    <article className="min-w-0 break-inside-avoid">
      {block.title && <Title lang="en" className="text-base font-semibold text-stone-900">{block.title}</Title>}
      <div lang="en" className="mt-1.5 max-w-[70ch] space-y-2 text-[15px] leading-relaxed text-stone-700">
        {block.paras.map((p, i) => <p key={i}>{p}</p>)}
        {block.points?.map((g, i) =>
          g.label && g.items.length === 1 ? (
            <p key={i}><span className="font-medium text-stone-900">{g.label}:</span> {g.items[0]}</p>
          ) : (
            <div key={i}>
              {g.label && <p className="font-medium text-stone-900">{g.label}</p>}
              <ul className="mt-1 list-disc space-y-1 pl-5 marker:text-amber-600">{g.items.map((x) => <li key={x}>{x}</li>)}</ul>
            </div>
          ),
        )}
      </div>
      <Because facts={block.because} />
    </article>
  )
}

function Working({ label, value }: { label: string; value: Reduction }) {
  return (
    <div>
      <dt className="font-medium text-stone-900">{label}</dt>
      <dd className="mt-1 space-y-0.5 tabular-nums">
        {value.steps.map((s, i) => <p key={i}>{s.terms.length > 1 ? `${s.terms.join(" + ")} = ` : ""}<strong className="font-semibold text-stone-900">{s.sum}</strong></p>)}
      </dd>
    </div>
  )
}

function Fact({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <dt className="text-sm text-stone-600">{label}</dt>
      <dd className="mt-0.5 break-words font-playfair text-2xl font-semibold lining-nums text-stone-900">{value}</dd>
      {note && <dd className="mt-0.5 text-[13px] text-stone-600">{note}</dd>}
    </div>
  )
}

/** The whole report. `actions` are the buttons the reader gets; a shared page has none. */
export function LoShuReport({ report, actions }: { report: Report; actions?: ReactNode }) {
  const tr = useTr()
  const { result: r, method, cells, sections } = report
  const [picked, setPicked] = useState<Digit | null>(null)
  const cell = cells.find((c) => c.n === (picked ?? r.repeated[0] ?? r.driver.result)) ?? cells[0]
  const compound = (x: Reduction) => (x.compound > 9 ? tr("Compound number {n}", { n: x.compound }) : undefined)

  return (
    <div className="lo-shu-report space-y-6">
      {actions}

      <dl className={cn(CARD, "grid grid-cols-2 divide-stone-200 overflow-hidden max-md:[&>*:last-child]:col-span-2 max-md:[&>*:nth-child(n+3)]:border-t md:grid-cols-5 md:divide-x")}>
        <Fact label={tr("Driver (Mulank)")} value={r.driver.result} note={compound(r.driver)} />
        <Fact label={tr("Conductor (Bhagyank)")} value={r.conductor.result} note={compound(r.conductor)} />
        <Fact label={tr("Numbers present")} value={r.present.join(" ")} />
        <Fact label={tr("Numbers missing")} value={r.missing.join(" ") || tr("None")} />
        <Fact label={tr("Repeated numbers")} value={r.repeated.map((n) => `${n}×${r.counts[n]}`).join(" ") || tr("None")} />
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="lg:sticky lg:top-[calc(var(--header-h,64px)+1.25rem)]">
          <LoShuGrid report={report} picked={cell.n} onPick={setPicked} />
        </div>
        <section aria-live="polite" aria-labelledby="lo-shu-cell" className={cn(CARD, "p-5 sm:p-6")}>
          <h2 id="lo-shu-cell" lang="en" className="font-playfair text-2xl font-semibold text-stone-900">{cell.name}</h2>
          <p className="mt-1 text-sm text-stone-600">
            {cell.count === 0 ? tr("Missing") : cell.count === 1 ? tr("Appears once") : tr("Appears {count} times", { count: cell.count })}
          </p>
          <p lang="en" className="mt-2 text-[15px] leading-relaxed text-stone-700">{cell.position}</p>
          <div className="mt-5 space-y-5">{cell.blocks.map((b) => <Passage key={b.id} block={b} level={3} />)}</div>
        </section>
      </div>

      <details className={cn(CARD, "group p-5 sm:p-6")}>
        <summary className="cursor-pointer rounded text-base font-semibold text-stone-900 outline-none focus-visible:ring-2 focus-visible:ring-amber-500">{tr("How this was calculated")}</summary>
        <div className="mt-4 grid gap-6 text-[15px] text-stone-700 md:grid-cols-2">
          <div lang="en">
            <p className="font-medium text-stone-900">{method.name}</p>
            <p className="mt-1">{method.summary}</p>
            <ol className="mt-3 list-decimal space-y-1 pl-5">{method.rules.map((x) => <li key={x}>{x}</li>)}</ol>
          </div>
          <dl className="space-y-4">
            {r.date && (
              <div>
                <dt className="font-medium text-stone-900">{tr("Digits placed in the grid")}</dt>
                <dd className="mt-1 tabular-nums">{showDate(r.date)} → {r.placed.map((p) => p.digit).join(", ")}</dd>
              </div>
            )}
            {r.driver.steps.length > 0 && <Working label={tr("Driver (Mulank)")} value={r.driver} />}
            {r.conductor.steps.length > 0 && <Working label={tr("Conductor (Bhagyank)")} value={r.conductor} />}
          </dl>
        </div>
        <p className="mt-4 text-[13px] text-stone-600">{tr("Method version {v} · Text version {t}", { v: method.version, t: report.content })}</p>
      </details>

      <nav aria-label={tr("Parts of the report")} className="no-print -mx-1 flex gap-1.5 overflow-x-auto px-1 py-1 sm:flex-wrap">
        {sections.map((s) => (
          <a key={s.id} lang="en" href={`#report-${s.id}`} className="shrink-0 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-700 outline-none transition-colors hover:border-stone-400 hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-amber-500">{s.title}</a>
        ))}
      </nav>

      {sections.map((s) => (
        <section key={s.id} id={`report-${s.id}`} aria-labelledby={`report-${s.id}-title`} className={cn(CARD, "scroll-mt-[calc(var(--header-h,64px)+1rem)] p-5 sm:p-6 lg:p-8")}>
          <h2 id={`report-${s.id}-title`} lang="en" className="font-playfair text-2xl font-semibold text-stone-900">{s.title}</h2>
          {s.intro && <p lang="en" className="mt-1.5 max-w-[70ch] text-[15px] text-stone-600">{s.intro}</p>}
          {s.blocks.length > 0 && <div className={cn("mt-6 grid gap-x-10 gap-y-8", s.blocks.length > 1 && "lg:grid-cols-2")}>{s.blocks.map((b) => <Passage key={b.id} block={b} />)}</div>}
        </section>
      ))}

      <section className="px-1 text-[13px] leading-relaxed text-stone-600">
        <p>{tr("Numerology is a tradition and not a science. Use this report for reflection, and not for decisions about health, money or marriage.")}</p>
        <h2 className="mt-4 font-semibold text-stone-800">{tr("Sources")}</h2>
        <ul lang="en" className="mt-1 space-y-1">
          {report.sources.map((x) => (
            <li key={x.id}>{x.url ? <a href={x.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2">{x.title}</a> : x.title}. {x.note}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
