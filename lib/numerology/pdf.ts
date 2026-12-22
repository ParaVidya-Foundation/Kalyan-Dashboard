import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib"
import { SQUARE } from "./lo-shu"
import { showDate, type Block, type Fact, type Report } from "./report"

/** The report as an A4 PDF, made in the browser: nothing is sent anywhere. The built-in fonts cover English only, as is the text. */
const W = 595.28
const H = 841.89
const M = 54
const INK = rgb(0.11, 0.1, 0.09)
const SOFT = rgb(0.34, 0.33, 0.31)
const GOLD = rgb(0.6, 0.38, 0.03)
const LINE = rgb(0.84, 0.82, 0.8)

/** Characters outside the fonts' set would stop the export. */
export const plain = (s: string) => s.replace(/→/g, "to").replace(/[^\x20-\x7e\u00a0-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g, "?")

const fact = (f: Fact) =>
  f.kind === "driver" ? `Driver ${f.n}` : f.kind === "conductor" ? `Conductor ${f.n}` : f.kind === "line" ? `${f.name} ${f.numbers.join("-")} ${f.missing.length ? `(missing ${f.missing.join(", ")})` : "(complete)"}` : f.count ? `${f.n} \u00d7${f.count}` : `${f.n} missing`

export async function reportPdf(report: Report, title?: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setTitle(plain(title ? `Lo Shu Grid: ${title}` : "Lo Shu Grid report"))
  doc.setCreator("KALYAN")
  const [body, bold, serif] = await Promise.all([doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold), doc.embedFont(StandardFonts.TimesRomanBold)])
  let page: PDFPage = doc.addPage([W, H])
  let y = H - M
  const room = (need: number) => {
    if (y - need >= M + 14) return
    page = doc.addPage([W, H])
    y = H - M
  }
  const wrap = (text: string, font: PDFFont, size: number, width: number) => {
    const out: string[] = []
    let row = ""
    for (const word of plain(text).split(/\s+/)) {
      const next = row ? `${row} ${word}` : word
      if (row && font.widthOfTextAtSize(next, size) > width) {
        out.push(row)
        row = word
      } else row = next
    }
    return row ? [...out, row] : out
  }
  const write = (text: string, { font = body, size = 10, color = INK, x = M, gap = 5, keep = 0, bullet = false } = {}) => {
    const rows = wrap(text, font, size, W - M - x)
    const step = size * 1.42
    room(Math.min(rows.length, 2) * step + keep)
    rows.forEach((row, i) => {
      room(step)
      if (bullet && i === 0) page.drawText("\u2022", { x: x - 10, y: y - size, size, font: body, color: GOLD })
      page.drawText(row, { x, y: y - size, size, font, color })
      y -= step
    })
    y -= gap
  }
  const passage = (b: Block) => {
    if (b.title) write(b.title, { font: bold, size: 11, gap: 2, keep: 48 })
    b.paras.forEach((p) => write(p))
    b.points?.forEach((g) => {
      if (g.label) write(g.label, { font: bold, size: 9.5, gap: 1, keep: 14 })
      g.items.forEach((i) => write(i, { x: M + 12, gap: 2, bullet: true }))
      y -= 3
    })
    if (b.because.length) write(`Based on: ${[...new Set(b.because.map(fact))].join(" \u2022 ")}`, { size: 8.5, color: SOFT, gap: 9 })
    else y -= 5
  }

  const r = report.result
  write("Lo Shu Grid report", { font: serif, size: 26, gap: 4 })
  if (title) write(title, { size: 13, color: SOFT, gap: 2 })
  if (r.date) write(`Date of birth: ${showDate(r.date)}`, { size: 11, color: SOFT })
  write(`Method: ${report.method.name} (version ${report.method.version}). Text version ${report.content}.`, { size: 9, color: SOFT, gap: 14 })

  const cell = 62
  const top = y
  SQUARE.forEach((n, i) => {
    const [x, cy] = [M + (i % 3) * cell, top - (Math.floor(i / 3) + 1) * cell]
    const count = r.counts[n]
    page.drawRectangle({ x, y: cy, width: cell, height: cell, borderColor: count ? GOLD : LINE, borderWidth: 1, color: count > 1 ? rgb(1, 0.96, 0.85) : undefined })
    const text = count ? String(n).repeat(count) : String(n)
    const size = Math.min(24, (cell - 10) / (text.length * 0.5))
    page.drawText(text, { x: x + (cell - serif.widthOfTextAtSize(text, size)) / 2, y: cy + cell / 2 - size / 3, size, font: serif, color: count ? INK : LINE })
  })
  const facts: [string, string][] = [
    ["Driver (Mulank)", `${r.driver.result}${r.driver.compound > 9 ? ` (from ${r.driver.compound})` : ""}`],
    ["Conductor (Bhagyank)", `${r.conductor.result}${r.conductor.compound > 9 ? ` (from ${r.conductor.compound})` : ""}`],
    ["Present", r.present.join(", ")],
    ["Missing", r.missing.join(", ") || "None"],
    ["Repeated", r.repeated.map((n) => `${n} \u00d7${r.counts[n]}`).join(", ") || "None"],
    ["Complete lines", r.planes.filter((p) => p.complete).map((p) => p.numbers.join("-")).join(", ") || "None"],
  ]
  facts.forEach(([k, v], i) => {
    page.drawText(k, { x: M + 3 * cell + 28, y: top - 16 - i * 30, size: 9, font: body, color: SOFT })
    page.drawText(plain(v), { x: M + 3 * cell + 28, y: top - 29 - i * 30, size: 12, font: bold, color: INK })
  })
  y = top - 3 * cell - 22

  for (const s of report.sections) {
    room(90)
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: LINE })
    y -= 14
    write(s.title, { font: serif, size: 17, color: GOLD, gap: 3, keep: 40 })
    if (s.intro) write(s.intro, { size: 9.5, color: SOFT, gap: 8 })
    s.blocks.forEach(passage)
  }
  room(90)
  write("How this was calculated", { font: serif, size: 17, color: GOLD, gap: 3, keep: 40 })
  report.method.rules.forEach((x) => write(x, { x: M + 12, gap: 2, bullet: true }))
  const working = (label: string, x: typeof r.conductor) => x.steps.length && write(`${label}: ${x.steps.map((s) => (s.terms.length > 1 ? `${s.terms.join(" + ")} = ${s.sum}` : `${s.sum}`)).join("; ")}`)
  y -= 4
  working("Driver", r.driver)
  working("Conductor", r.conductor)
  write("Sources", { font: bold, size: 11, gap: 2, keep: 20 })
  report.sources.forEach((s) => write(`${s.title}. ${s.note}${s.url ? ` ${s.url}` : ""}`, { size: 8.5, color: SOFT, gap: 3 }))
  y -= 6
  write("Numerology is a tradition and not a science. Use this report for reflection, and not for decisions about health, money or marriage.", { size: 9, color: SOFT })

  const pages = doc.getPages()
  pages.forEach((p, i) => p.drawText(`KALYAN \u2022 Lo Shu Grid \u2022 ${i + 1} / ${pages.length}`, { x: M, y: 30, size: 8, font: body, color: SOFT }))
  return doc.save()
}
