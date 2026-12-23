import type { DashaPeriod } from "@/lib/astro/dasha"

/** The dates behind the Dasha sheet. Nothing is recalculated: sub-periods come from the engine, and only 120 years from birth are shown. */
export type Children = (p: DashaPeriod) => DashaPeriod[]
const DAY = 86_400_000

/** Sub-periods are worked out once for each period, however often it is opened. */
export function remembered(getChildren?: Children): Children {
  const seen = new WeakMap<DashaPeriod, DashaPeriod[]>()
  return (p) => {
    let kids = seen.get(p)
    if (!kids) seen.set(p, (kids = p.sub?.length ? p.sub : (getChildren?.(p) ?? [])))
    return kids
  }
}

export type Span = { from: number; to: number }
/** Birth to 120 dasha years later. A year's periods (Mudda) have no birth and are shown whole. */
export const lifeSpan = (birth: string | undefined, yearDays: number): Span => (birth ? { from: Date.parse(birth), to: Date.parse(birth) + 120 * yearDays * DAY } : { from: -Infinity, to: Infinity })

/** The part of a period inside the span, or null when it is over before birth or starts after 120 years. */
export function within(p: DashaPeriod, span: Span): Span | null {
  const [from, to] = [Math.max(Date.parse(p.start), span.from), Math.min(Date.parse(p.end), span.to)]
  return from < to ? { from, to } : null
}

/** Periods with something in the span. A sheet shows earlier ones as dashes, so rows keep them (`before`). */
export const shown = (periods: DashaPeriod[], span: Span, before = false) => periods.filter((p) => Date.parse(p.start) < span.to && (before || Date.parse(p.end) > span.from))

export const daysOf = (p: DashaPeriod) => Math.round((Date.parse(p.end) - Date.parse(p.start)) / DAY)
export const contains = (p: DashaPeriod, at: number | null) => at !== null && Date.parse(p.start) <= at && at < Date.parse(p.end)
/** How much of a period is over, 0 to 1. */
export const progress = (p: DashaPeriod, at: number) => Math.min(1, Math.max(0, (at - Date.parse(p.start)) / (Date.parse(p.end) - Date.parse(p.start))))

const two = (n: number) => String(n).padStart(2, "0")
/** 08-06-2004, and with the time for periods of hours (UTC, as every stored period). */
export function sheetDate(ms: number, withTime = false): string {
  const d = new Date(ms)
  const day = `${two(d.getUTCDate())}-${two(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`
  return withTime ? `${day} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` : day
}

/** The periods running at a moment, down to `depth` levels. */
export function chainAt(periods: DashaPeriod[], at: number, depth: number, children: Children): DashaPeriod[] {
  const chain: DashaPeriod[] = []
  let level = periods
  while (chain.length < depth) {
    const p = level.find((x) => contains(x, at))
    if (!p) break
    chain.push(p)
    level = children(p)
  }
  return chain
}
