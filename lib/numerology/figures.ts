import { DIGITS, type Digit, type LoShuResult } from "./lo-shu"
import type { Report } from "./report"
import { SECTIONS } from "./types"

/** What the charts show, on the page and in the PDF. Everything is counted from the report itself. */

/** How often each number comes from the date, and how often from the Driver and Conductor. */
export function origins(r: LoShuResult): Record<Digit, { date: number; added: number }> {
  return Object.fromEntries(DIGITS.map((n) => {
    const added = r.placed.filter((p) => p.digit === n && p.from !== "date").length
    return [n, { date: r.counts[n] - added, added }]
  })) as Record<Digit, { date: number; added: number }>
}

/** The numbers read for each part of life. The two opening texts about personality rest on other results and are left out. */
export const areaNumbers = (report: Report): { id: string; title: string; numbers: { n: Digit; count: number }[] }[] =>
  report.sections.filter((s) => (SECTIONS as readonly string[]).includes(s.id)).map((s) => {
    const seen = new Map<Digit, number>()
    for (const b of s.blocks) if (b.id !== "overall" && b.id !== "strengths") for (const f of b.because) if (f.kind === "count") seen.set(f.n, f.count)
    return { id: s.id, title: s.title, numbers: [...seen].sort((a, b) => a[0] - b[0]).map(([n, count]) => ({ n, count })) }
  }).filter((a) => a.numbers.length)

/** How many digits stand on each row and column. */
export const weights = (report: Report): { id: string; name: string; total: number }[] =>
  report.result.planes.slice(0, 6).map((p) => ({ id: p.id, name: (report.lines.find((l) => l.id === p.id)?.name ?? "").replace(/ (plane|row|column)$/i, ""), total: p.numbers.reduce((a, n) => a + report.result.counts[n], 0) }))

/** The corners of a regular shape, first one on top. */
export const corner = (i: number, of: number, radius: number): [number, number] => {
  const a = (i / of) * 2 * Math.PI - Math.PI / 2
  return [Math.cos(a) * radius, Math.sin(a) * radius]
}
