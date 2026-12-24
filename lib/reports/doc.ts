import type { PlanetId } from "@/lib/astro/constants"

/**
 * A report as plain data: chapters made of blocks. The builders (chapters.ts) fill it from calculated results,
 * and the PDF designer (pdf.ts) draws it. Nothing here knows about pages.
 */
export type Mark = "good" | "care" | "neutral"
export type ChartFigure = { title: string; note?: string; ascendant: number; signs: Partial<Record<PlanetId, number>>; retrograde?: PlanetId[] }
export type Bar = { label: string; value: number; show: string; color?: string; tone?: Mark }
export type Span = { label: string; /** For a bar too narrow for the label; its first two letters when left out. */ short?: string; start: string; end: string; color: string; now?: boolean }

export type Block =
  | { type: "heading"; text: string }
  | { type: "text"; text: string; soft?: boolean }
  | { type: "bullets"; items: string[] }
  /** Label and value pairs in two columns. */
  | { type: "facts"; rows: [string, string][] }
  /** `widths` are shares of the page; `right` lists columns set to the right. */
  | { type: "table"; head: string[]; rows: string[][]; widths: number[]; right?: number[]; strong?: number[] }
  | { type: "charts"; charts: ChartFigure[]; perRow: 1 | 2 | 3 }
  /** Horizontal bars from zero, with an optional line that marks a needed value. */
  | { type: "bars"; bars: Bar[]; max: number; mark?: number }
  /** One upright bar per house or sign. */
  | { type: "columns"; bars: Bar[]; max: number }
  | { type: "timeline"; spans: Span[] }
  /** One finding: what it says, what in the chart it rests on, and where the rule comes from. */
  | { type: "reading"; title: string; mark?: Mark; paras: string[]; because?: string; source?: string }
  /** Short points in two columns, for the summary. */
  | { type: "cards"; items: { title: string; text: string; mark?: Mark }[] }
  | { type: "note"; title?: string; text: string; mark?: Mark }
  /** The three by three number square. */
  | { type: "square"; counts: Record<number, number> }

export type Chapter = { id: string; title: string; intro?: string; blocks: Block[] }
export type ReportDoc = {
  title: string
  subtitle: string
  person: string
  born: string
  /** Drawn on the cover. */
  cover: { chart: ChartFigure } | { counts: Record<number, number> }
  made: string
  chapters: Chapter[]
}
