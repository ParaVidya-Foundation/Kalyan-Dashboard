"use client"

import { useEffect, useMemo, useState } from "react"
import { LocateFixed } from "lucide-react"
import { SIGNS, type PlanetId } from "@/lib/astro/constants"
import { activePeriods, type DashaPeriod } from "@/lib/astro/dasha"
import { PLANET_COLORS, tint } from "@/lib/viz/planets"
import { periodPlanet, positionIn } from "@/lib/viz/read"
import { cn } from "@/lib/utils"
import { Legend, TipBody, useTip } from "./kit"
import { tr, useTr, type Translate } from "@/lib/i18n"

const DAY = 86400000
const YEAR = 365.25 * DAY
const span = (p: DashaPeriod) => Date.parse(p.end) - Date.parse(p.start)
const isSame = (a: DashaPeriod | undefined, b: DashaPeriod) => !!a && a.start === b.start && a.lord === b.lord
const abbr = (lord: string) => SIGNS.find((s) => s.name === lord)?.abbr ?? lord.slice(0, 2)
/** A short label in the reader's language: the sign's abbreviation, or the start of the translated name (whole letters, never half a syllable). */
const shortName = (tr: Translate, lord: string) => {
  const short = tr(abbr(lord))
  if (short !== abbr(lord) || !/[A-Za-z]/.test(abbr(lord))) return short
  const name = tr(lord)
  if (name === lord) return short
  const letters = Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name), (s) => s.segment)
  return letters.slice(0, 2).join("")
}

export function lengthText(ms: number): string {
  const months = Math.round(ms / (YEAR / 12))
  if (months >= 12) return [`${Math.floor(months / 12)} y`, months % 12 ? `${months % 12} m` : ""].filter(Boolean).join(" ")
  if (months >= 2) return tr("{months} months", { months })
  const days = ms / DAY
  return days >= 2 ? tr("{days} days", { days: Math.round(days) }) : tr("{value} hours", { value: Math.round(days * 24) })
}

/** "Moon" for Vimshottari; "Mangala (Moon)" for Yogini, whose periods have names of their own. */
function legendLabel(id: PlanetId, periods: DashaPeriod[]) {
  const names = [...new Set(periods.filter((p) => periodPlanet(p) === id).map((p) => p.lord))].filter((n) => n !== id)
  return names.length ? `${names.join(", ")} (${id})` : id
}

/**
 * Periods drawn to scale. Choosing one opens the next level under it; it starts on today's chain.
 * Dates are those of the stored periods (UTC): nothing is recalculated here.
 */
export function DashaTimeline({ periods, getChildren, maxDepth = 2, levels, birth, note }: {
  periods: DashaPeriod[]
  getChildren?: (p: DashaPeriod) => DashaPeriod[]
  maxDepth?: number
  levels?: readonly string[]
  /** ISO birth instant, to show ages. */
  birth?: string
  note?: string
}) {
  const tr = useTr()
  const tip = useTip()
  // The server cannot know the reader's "now", so the marker appears once the page is live.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => setNow(Date.now()), [])
  const current = useMemo(() => (now === null ? [] : activePeriods(periods, new Date(now)).slice(0, 2)), [periods, now])
  const [chosen, setChosen] = useState<DashaPeriod[] | null>(null)
  useEffect(() => setChosen(null), [periods])
  const path = chosen ?? current

  const rows: { periods: DashaPeriod[]; picked?: DashaPeriod }[] = [{ periods, picked: path[0] }]
  for (let d = 0; d < path.length && d + 1 < maxDepth; d++) {
    const kids = path[d].sub?.length ? path[d].sub! : getChildren?.(path[d])
    if (!kids?.length) break
    rows.push({ periods: kids, picked: path[d + 1] })
  }
  const focus = path[path.length - 1]
  const age = (iso: string) => Math.max(0, (Date.parse(iso) - Date.parse(birth!)) / YEAR).toFixed(1)
  const running = now !== null && !!focus && Date.parse(focus.start) <= now && now < Date.parse(focus.end)

  return (
    <div className="@container space-y-4">
      {rows.map((row, depth) => {
        const total = row.periods.reduce((s, p) => s + span(p), 0)
        const marker = now === null ? null : positionIn(row.periods, now)
        return (
          <div key={depth} className="motion-safe:animate-[rise_.35s_ease-out_both]">
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs text-gray-600">
              <span>
                <b className="text-gray-900">{tr(levels?.[depth] ?? (depth === 0 ? "Main periods" : "Sub-periods"))}</b>
                {depth > 0 && tr(" in {name}", { name: path.slice(0, depth).map((p) => tr(p.lord)).join(" / ") })}
              </span>
              <span className="shrink-0 tabular-nums">
                {tr("{name} to {name2}", { name: row.periods[0].start.slice(0, depth ? 7 : 4), name2: row.periods[row.periods.length - 1].end.slice(0, depth ? 7 : 4) })}
              </span>
            </div>
            <div className="relative pt-4">
              <div className="flex h-12 gap-[2px]">
                {row.periods.map((p) => {
                  const color = PLANET_COLORS[periodPlanet(p)]
                  const share = span(p) / total
                  const on = isSame(row.picked, p)
                  return (
                    <button
                      key={p.start + p.lord}
                      type="button"
                      aria-pressed={on}
                      aria-label={tr("{lord}, {name} to {name2}", { lord: p.lord, name: p.start.slice(0, 10), name2: p.end.slice(0, 10) })}
                      onClick={() => setChosen([...path.slice(0, depth), p])}
                      {...tip.on(
                        <TipBody title={p.lord}>
                          <p className="tabular-nums">
                            {tr("{name} to {name2}", { name: p.start.slice(0, 10), name2: p.end.slice(0, 10) })}
                          </p>
                          <p>{tr(lengthText(span(p)))}</p>
                        </TipBody>,
                      )}
                      className={cn(
                        "min-w-0 overflow-hidden rounded-md border-t-4 text-xs font-semibold text-gray-900 transition-[background-color,box-shadow,filter] duration-300 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600",
                        on ? "shadow-md" : "hover:brightness-95",
                      )}
                      style={{ flex: `${share} 1 0`, borderColor: color, backgroundColor: tint(color, on ? 0.42 : 0.14) }}
                    >
                      {share > 0.11 ? (
                        <>
                          <span className="hidden @xl:inline">{tr(p.lord)}</span>
                          <span className="@xl:hidden">{shortName(tr, p.lord)}</span>
                        </>
                      ) : share > 0.06 ? (
                        shortName(tr, p.lord)
                      ) : share > 0.028 ? (
                        <span className="hidden @2xl:inline">{shortName(tr, p.lord)}</span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
              {marker !== null && (
                <div aria-hidden className="pointer-events-none absolute bottom-0 top-0 w-0.5 -translate-x-1/2 bg-gray-900" style={{ left: `${marker * 100}%` }}>
                  <span className="absolute left-1/2 top-0 rounded-full bg-gray-900 px-1.5 py-px text-[10px] font-semibold leading-tight text-white" style={{ transform: `translateX(${marker < 0.04 ? "0" : marker > 0.96 ? "-100%" : "-50%"})` }}>
                    {tr("Now")}
                  </span>
                </div>
              )}
            </div>
          </div>
        )
      })}

      {focus && (
        <div aria-live="polite" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-100 bg-amber-50/50 px-4 py-3">
          <div>
            <p className="font-semibold text-gray-900">
              {tr(path.map((p) => tr(p.lord)).join(" / "))}
              {running && <span className="ml-2 rounded-full bg-gray-900 px-2 py-0.5 align-middle text-[11px] font-semibold text-white">{tr("Running now")}</span>}
            </p>
            <p className="text-sm text-gray-700">
              <span className="tabular-nums">
                {tr("{name} to {name2}", { name: focus.start.slice(0, 10), name2: focus.end.slice(0, 10) })}
              </span>
              {tr(` · ${lengthText(span(focus))}`)}
              {birth && tr(" · age {start} to {end}", { start: age(focus.start), end: age(focus.end) })}
            </p>
          </div>
          {chosen && current.length > 0 && (
            <button type="button" onClick={() => setChosen(null)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-medium text-gray-900 ring-1 ring-amber-200 hover:ring-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
              <LocateFixed className="h-4 w-4" aria-hidden />
              {tr("Go to today")}
            </button>
          )}
        </div>
      )}
      <Legend items={[...new Set(periods.map(periodPlanet))].map((id) => ({ color: PLANET_COLORS[id], label: legendLabel(id, periods) }))} />
      {note && <p className="text-xs text-gray-600">{tr(note)}</p>}
      {tip.node}
    </div>
  )
}
