import fontkit from "@pdf-lib/fontkit"
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib"
import { areaNumbers, corner, origins, weights } from "./figures"
import { DIGITS, SQUARE, type Digit, type Reduction } from "./lo-shu"
import { showDate, type Block, type Fact, type Report } from "./report"

/** The report as an A4 PDF, made in the browser: nothing is sent anywhere. */
const W = 595.28
const H = 841.89
const M = 48
/** Where the text of a passage begins; its title stands to the left. */
const TEXT = 208
const INK = rgb(0.11, 0.1, 0.09)
const BODY = rgb(0.24, 0.23, 0.21)
const SOFT = rgb(0.4, 0.38, 0.36)
const GOLD = rgb(0.706, 0.325, 0.035)
const INDIGO = rgb(0.31, 0.275, 0.898)
const PALE = rgb(1, 0.965, 0.86)
const CREAM = rgb(1, 0.985, 0.945)
const LINE = rgb(0.87, 0.85, 0.83)
const DARK = rgb(0.11, 0.098, 0.09)
const WHITE = rgb(1, 1, 1)
type Colour = ReturnType<typeof rgb>

/** The fonts cover Latin letters; anything else would come out as empty boxes. */
export const plain = (s: string) => s.replace(/→/g, "to").replace(/[^\x20-\x7e\u00a0-\u00ac\u00ae-\u00ff\u2013\u2014\u2018\u2019\u201c\u201d\u2022\u2026]/g, "?")

export type Assets = { body: Uint8Array; bold: Uint8Array; serif: Uint8Array; logo: Uint8Array }
export async function loadAssets(): Promise<Assets> {
  const get = async (name: string) => {
    const r = await fetch(`/fonts/report/${name}`)
    if (!r.ok) throw new Error("Couldn't load the fonts.")
    return new Uint8Array(await r.arrayBuffer())
  }
  const [body, bold, serif, logo] = await Promise.all([get("inter-regular.ttf"), get("inter-semibold.ttf"), get("playfair-semibold.ttf"), get("logo.png")])
  return { body, bold, serif, logo }
}

export async function reportPdf(report: Report, assets: Assets, name?: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  doc.setTitle("Lo Shu Grid Report")
  doc.setAuthor("Kalyan")
  doc.setCreator("Kalyan")
  doc.setLanguage("en")
  const [body, bold, serif, logo] = await Promise.all([doc.embedFont(assets.body), doc.embedFont(assets.bold), doc.embedFont(assets.serif), doc.embedPng(assets.logo)])
  const r = report.result
  // A name in another script is left out: these fonts can't write it.
  const who = name?.trim() && plain(name.trim()) === name.trim() ? name.trim() : ""

  let page: PDFPage = doc.addPage([W, H])
  let y = H - M
  const next = () => {
    page = doc.addPage([W, H])
    y = H - M
  }
  const room = (need: number) => y - need < M + 22 && next()

  // ---- Drawing
  const rows = (text: string, font: PDFFont, size: number, width: number) => {
    const out: string[] = []
    let row = ""
    for (const word of plain(text).split(/\s+/)) {
      const longer = row ? `${row} ${word}` : word
      if (row && font.widthOfTextAtSize(longer, size) > width) {
        out.push(row)
        row = word
      } else row = longer
    }
    return row ? [...out, row] : out
  }
  /** One line at a fixed place, `at` its left edge, middle or right edge. */
  const put = (text: string, x: number, base: number, { font = body, size = 10, color = INK, at = 0 }: { font?: PDFFont; size?: number; color?: Colour; at?: 0 | 0.5 | 1 } = {}) =>
    page.drawText(plain(text), { x: x - font.widthOfTextAtSize(plain(text), size) * at, y: base, size, font, color })
  const box = (x: number, base: number, w: number, h: number, radius: number, { fill, edge, width = 0.8, dash }: { fill?: Colour; edge?: Colour; width?: number; dash?: boolean }) =>
    page.drawSvgPath(`M${radius},0 H${w - radius} Q${w},0 ${w},${radius} V${h - radius} Q${w},${h} ${w - radius},${h} H${radius} Q0,${h} 0,${h - radius} V${radius} Q0,0 ${radius},0 Z`, { x, y: base + h, color: fill, borderColor: edge, borderWidth: edge ? width : 0, ...(dash && { borderDashArray: [2.5, 2] }) })
  /** A number that is in the grid, or a dashed empty tile. */
  const tile = (n: number, on: boolean, x: number, base: number, size: number) => {
    box(x, base, size, size, size / 4, on ? { fill: PALE } : { edge: SOFT, width: 0.6, dash: true })
    put(String(n), x + size / 2, base + size / 2 - size * 0.19, { font: bold, size: size * 0.52, at: 0.5, color: on ? GOLD : SOFT })
  }
  const write = (text: string, { font = body, size = 10.5, color = BODY, x = TEXT, gap = 6, bullet = false, lead = 1.55 }: { font?: PDFFont; size?: number; color?: Colour; x?: number; gap?: number; bullet?: boolean; lead?: number } = {}) => {
    const all = rows(text, font, size, W - M - x)
    // Two lines stay together at the foot of a page.
    room(Math.min(all.length, 2) * size * lead)
    all.forEach((row, i) => {
      room(size * lead)
      if (bullet && i === 0) page.drawCircle({ x: x - 9, y: y - size * 0.72, size: 1.7, color: GOLD })
      put(row, x, y - size, { font, size, color })
      y -= size * lead
    })
    y -= gap
  }

  // ---- Cover
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: CREAM })
  page.drawRectangle({ x: 0, y: H - 8, width: W, height: 8, color: GOLD })
  page.drawImage(logo, { x: W / 2 - 35, y: H - 122, width: 70, height: 70 })
  put("KALYAN", W / 2, H - 144, { font: bold, size: 11, at: 0.5 })
  put("Lo Shu Grid Report", W / 2, H - 204, { font: serif, size: 36, at: 0.5 })
  const under = [who, r.date && showDate(r.date)].filter(Boolean).join("   \u2022   ")
  if (under) {
    let size = 13
    while (body.widthOfTextAtSize(under, size) > W - 2 * M && size > 7) size -= 0.5
    put(under, W / 2, H - 230, { size, color: SOFT, at: 0.5 })
  }
  const cell = 92
  const side = 3 * cell + 32
  const gridX = (W - side) / 2
  const gridY = H - 262 - side
  box(gridX, gridY, side, side, 20, { fill: DARK })
  const from = origins(r)
  SQUARE.forEach((n, i) => {
    const [x, base] = [gridX + 10 + (i % 3) * (cell + 6), gridY + side - 10 - cell - Math.floor(i / 3) * (cell + 6)]
    const count = r.counts[n]
    box(x, base, cell, cell, 12, count ? { fill: rgb(0.2, 0.18, 0.165), edge: rgb(0.6, 0.45, 0.2) } : { edge: rgb(0.45, 0.42, 0.4), dash: true })
    const text = count ? String(n).repeat(count) : String(n)
    const size = Math.min(40, (cell - 16) / (serif.widthOfTextAtSize(text, 1) || 1))
    put(text, x + cell / 2, base + cell / 2 - size * 0.34 + (count === 1 ? 0 : 5), { font: serif, size, at: 0.5, color: count ? rgb(1, 0.93, 0.72) : rgb(0.6, 0.57, 0.54) })
    if (count !== 1) put(count ? `\u00d7${count}` : "Missing", x + cell / 2, base + 9, { size: 9, at: 0.5, color: count ? rgb(0.98, 0.82, 0.45) : rgb(0.75, 0.72, 0.69) })
  })
  const facts: [string, string, boolean][] = [
    ["Driver (Mulank)", String(r.driver.result), true], ["Conductor (Bhagyank)", String(r.conductor.result), true],
    ["Present", r.present.join(" "), false], ["Missing", r.missing.join(" ") || "None", false], ["Repeated", r.repeated.map((n) => `${n}\u00d7${r.counts[n]}`).join(", ") || "None", false],
  ]
  const wide = (W - 2 * M - 40) / 2
  const third = (W - 2 * M - 80 - 20) / 3
  facts.forEach(([label, value, strong], i) => {
    const w = strong ? (wide - 25) : third
    const x = strong ? W / 2 + (i ? 5 : -5 - w) : M + 40 + (i - 2) * (third + 10)
    const base = gridY - (strong ? 84 : 144)
    box(x, base, w, strong ? 64 : 50, 10, strong ? { fill: WHITE, edge: GOLD } : { fill: WHITE, edge: LINE })
    let size = strong ? 28 : 16
    while (serif.widthOfTextAtSize(value, size) > w - 16) size -= 0.5
    put(label, x + w / 2, base + (strong ? 46 : 35), { size: 9, at: 0.5, color: SOFT })
    put(value, x + w / 2, base + (strong ? 14 : 13), { font: serif, size, at: 0.5, color: strong ? GOLD : INK })
  })
  const short = report.sections.find((s) => s.id === "synthesis")?.blocks.find((b) => b.id === "closing")?.paras[0]
  if (short) rows(short, body, 10.5, W - 2 * M - 80).forEach((t, i) => put(t, W / 2, gridY - 172 - i * 16, { size: 10.5, at: 0.5, color: BODY }))

  // ---- Charts
  const half = (W - 2 * M - 16) / 2
  const panel = (x: number, base: number, h: number, title: string, note: string) => {
    box(x, base, half, h, 12, { fill: WHITE, edge: LINE })
    put(title, x + 14, base + h - 23, { font: bold, size: 11.5 })
    rows(note, body, 8.5, half - 28).forEach((t, i) => put(t, x + 14, base + h - 37 - i * 11.5, { size: 8.5, color: SOFT }))
  }
  const heading = (title: string) => {
    put(title, M, y - 24, { font: serif, size: 24 })
    page.drawRectangle({ x: M, y: y - 36, width: 40, height: 2.4, color: GOLD })
    y -= 54
  }
  next()
  heading("Your grid in charts")
  const tall = 236
  const right = M + half + 16

  let base = y - tall
  panel(M, base, tall, "How strong each number is", "One block for each time a number stands in your grid.")
  const top = Math.max(...DIGITS.map((n) => r.counts[n]))
  const unit = Math.min(44, 104 / top)
  const col = (half - 28) / 9
  DIGITS.forEach((n, i) => {
    const x = M + 14 + i * col
    for (let k = 0; k < r.counts[n]; k++) box(x + 2, base + 56 + k * unit, col - 4, unit - 2, Math.min(3, unit / 4), { fill: k < from[n].date ? GOLD : INDIGO })
    put(String(r.counts[n]), x + col / 2, base + 61 + r.counts[n] * unit, { font: bold, size: 8.5, at: 0.5, color: r.counts[n] ? INK : SOFT })
    page.drawLine({ start: { x: x + 2, y: base + 53 }, end: { x: x + col - 2, y: base + 53 }, thickness: 0.8, color: r.counts[n] ? SOFT : LINE })
    put(String(n), x + col / 2, base + 37, { font: serif, size: 14, at: 0.5, color: r.counts[n] ? INK : SOFT })
  })
  if (report.method.adds.length) {
    box(M + 14, base + 14, 8, 8, 2, { fill: GOLD })
    put("Date of birth", M + 26, base + 15, { size: 8.5, color: BODY })
    box(M + 94, base + 14, 8, 8, 2, { fill: INDIGO })
    put("Driver and Conductor", M + 106, base + 15, { size: 8.5, color: BODY })
  }

  panel(right, base, tall, "Balance of your grid", "How many digits stand on each row and column.")
  const axes = weights(report)
  const most = Math.max(3, ...axes.map((a) => a.total))
  const [cx, cy, reach] = [right + half / 2, base + 92, 60]
  /** SVG paths grow downwards, as `corner` does. */
  const shape = (value: (i: number) => number) => `M${axes.map((_, i) => corner(i, 6, (value(i) / most) * reach).map((v) => v.toFixed(2)).join(",")).join(" L")} Z`
  for (const f of [1 / 3, 2 / 3, 1]) page.drawSvgPath(shape(() => most * f), { x: cx, y: cy, borderColor: LINE, borderWidth: 0.6 })
  axes.forEach((_, i) => { const [x, dy] = corner(i, 6, reach); page.drawLine({ start: { x: cx, y: cy }, end: { x: cx + x, y: cy - dy }, thickness: 0.6, color: LINE }) })
  page.drawSvgPath(shape((i) => axes[i].total), { x: cx, y: cy, color: GOLD, opacity: 0.22, borderColor: GOLD, borderWidth: 1.4 })
  axes.forEach((a, i) => {
    const [px, py] = corner(i, 6, (a.total / most) * reach)
    page.drawCircle({ x: cx + px, y: cy - py, size: 2.6, color: GOLD })
    const [x, dy] = corner(i, 6, reach + 8)
    put(`${a.name} ${a.total}`, cx + x, cy - dy - (i === 0 ? 0 : i === 3 ? 7 : 3), { size: 8.5, at: i % 3 === 0 ? 0.5 : i < 3 ? 0 : 1, color: BODY })
  })

  base -= tall + 16
  panel(M, base, tall, "Numbers behind each part of life", "The tradition reads certain numbers for each area. Filled ones are in your grid.")
  areaNumbers(report).forEach((a, i) => {
    const at = base + tall - 74 - i * 32
    put(a.title, M + 14, at, { size: 9, color: INK })
    put(`${a.numbers.filter((x) => x.count).length} of ${a.numbers.length}`, M + half - 14, at, { font: bold, size: 9, at: 1 })
    const w = (half - 28 - (a.numbers.length - 1) * 3) / a.numbers.length
    a.numbers.forEach((x, k) => {
      box(M + 14 + k * (w + 3), at - 18, w, 13, 3, x.count ? { fill: GOLD } : { edge: SOFT, width: 0.5, dash: true })
      put(String(x.n), M + 14 + k * (w + 3) + w / 2, at - 14.7, { font: bold, size: 8, at: 0.5, color: x.count ? WHITE : SOFT })
    })
  })
  panel(right, base, tall, "The eight lines", "A line is complete when all three of its numbers are in the grid.")
  r.planes.forEach((p, i) => {
    const at = base + tall - 80 - i * 19
    put(report.lines.find((l) => l.id === p.id)?.name ?? "", right + 14, at + 4, { size: 9, font: p.complete ? bold : body, color: INK })
    p.numbers.forEach((n, k) => tile(n, p.present.includes(n), right + half - 14 - (3 - k) * 18, at, 15))
  })

  if (r.date) {
    base -= 16
    y = base
    put("How this was calculated", M, y - 16, { font: bold, size: 12 })
    const sum = (x: Reduction) => x.steps.map((s, i) => (s.terms.length > 1 ? `${i ? "" : `${s.terms.join(" + ")} = `}${i ? `, then ${s.terms.join(" + ")} = ` : ""}${s.sum}` : `${s.sum}`)).join("")
    const steps: [string, string][] = [
      ["In the grid", `${r.placed.filter((p) => p.from === "date").map((p) => p.digit).join(", ")}  (the digits of ${showDate(r.date)}, without zeros)`],
      ["Driver", sum(r.driver)], ["Conductor", sum(r.conductor)],
      ...(report.method.adds.length ? [["Both methods", "The digits of the date, plus the Driver and the Conductor once each (blue in the first chart)."] as [string, string]] : []),
    ]
    steps.forEach(([k, v], i) => {
      put(k, M, y - 36 - i * 16, { font: bold, size: 9 })
      put(v, M + 80, y - 36 - i * 16, { size: 9, color: BODY })
    })
  }

  // ---- The text
  const numbers = (facts: Fact[]): [Digit, boolean][] => {
    const own = facts.find((f) => f.kind === "count")
    const line = facts.find((f) => f.kind === "line")
    return own?.kind === "count" ? [[own.n, own.count > 0]] : line?.kind === "line" ? line.numbers.map((n) => [n, !line.missing.includes(n)]) : []
  }
  const passage = (b: Block, tiles: boolean) => {
    room(76)
    const [start, sheet] = [y, page]
    let left = y
    if (b.title) for (const t of rows(b.title, bold, 11.5, TEXT - M - 24)) { put(t, M, left - 11, { font: bold, size: 11.5 }); left -= 16 }
    if (tiles) { numbers(b.because).forEach(([n, on], i) => tile(n, on, M + i * 25, left - 26, 21)); left -= 30 }
    b.paras.forEach((p) => write(p))
    b.points?.forEach((g) => {
      if (g.label) { room(58); write(g.label, { font: bold, size: 10, gap: 1, color: INK }) }
      g.items.forEach((i) => write(i, { x: g.items.length > 1 || !g.label ? TEXT + 14 : TEXT, gap: 3, bullet: g.items.length > 1 || !g.label }))
      y -= 4
    })
    if (page === sheet) y = Math.min(y, left)
    y -= 8
    if (y < start || page !== sheet) page.drawLine({ start: { x: TEXT, y: y + 4 }, end: { x: W - M, y: y + 4 }, thickness: 0.5, color: LINE })
    y -= 10
  }
  for (const s of report.sections) {
    if (y - 210 < M + 22 || page === doc.getPage(1)) next()
    else y -= 14
    heading(s.title)
    if (s.intro) write(s.intro, { x: M, size: 10.5, color: SOFT, gap: 14 })
    s.blocks.forEach((b) => passage(b, ["missing", "repeated", "lines"].includes(s.id)))
  }
  write("Numerology is a tradition and not a science. Use this report for reflection, and not for decisions about health, money or marriage.", { x: M, size: 9, color: SOFT })

  const pages = doc.getPages()
  pages.forEach((p, i) => {
    if (!i) return
    page = p
    p.drawImage(logo, { x: M, y: 24, width: 14, height: 14 })
    put("Kalyan  \u2022  Lo Shu Grid Report", M + 20, 28, { size: 8.5, color: SOFT })
    put(`${i + 1} / ${pages.length}`, W - M, 28, { size: 8.5, color: SOFT, at: 1 })
  })
  return doc.save()
}
