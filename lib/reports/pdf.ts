import { beginText, endMarkedContent, endText, moveText, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFOperator, PDFRef, rgb, setFillingColor, setFontAndSize, setTextRise, showText, type PDFFont, type PDFOperatorNames, type PDFPage } from "pdf-lib"
import { PLANET_ABBR, PLANET_IDS, type PlanetId } from "@/lib/astro/constants"
import { plain } from "@/lib/numerology/pdf"
import { PLANET_COLORS } from "@/lib/viz/planets"
import type { Bar, Block, ChartFigure, Mark, ReportDoc } from "./doc"
import { fontkit, shape, type Run } from "./shaper"

/** Draws a report as an A4 PDF, in the browser of the person it belongs to. Text stays text, so it can be searched and copied. */
const W = 595.28
const H = 841.89
const M = 50
const FULL = W - 2 * M
const TOP = H - 74
const BOTTOM = 62
const hex = (c: string) => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255)
const INK = hex("#1C1917")
const BODY = hex("#3F3A36")
const SOFT = hex("#6B635C")
const RED = hex("#8C1D2C")
const GOLD = hex("#B7791F")
const LEAF = hex("#D9B65D")
const CREAM = hex("#FDF8EC")
const PAPER = hex("#FFFEFA")
const LINE = hex("#E7DCC3")
const WHITE = rgb(1, 1, 1)
const TONE: Record<Mark, { bar: Colour; fill: Colour; word: string }> = {
  good: { bar: hex("#2F7D4F"), fill: hex("#EEF6EF"), word: "Support" },
  care: { bar: hex("#B4532A"), fill: hex("#FCF1EA"), word: "Take care" },
  neutral: { bar: LEAF, fill: CREAM, word: "" },
}
type Colour = ReturnType<typeof rgb>

/** The Indian scripts of Kalyan's languages. A name or place may be written in one of them; their fonts are loaded only then. */
const SCRIPTS = { devanagari: /[\u0900-\u097f]/, bengali: /[\u0980-\u09ff]/, telugu: /[\u0c00-\u0c7f]/, tamil: /[\u0b80-\u0bff]/ } as const
export type Script = keyof typeof SCRIPTS
const scriptOf = (s: string) => (Object.keys(SCRIPTS) as Script[]).find((k) => SCRIPTS[k].test(s.replace(/[\u0964\u0965]/g, "")))
export const scriptsIn = (s: string) => (Object.keys(SCRIPTS) as Script[]).filter((k) => SCRIPTS[k].test(s))
/** Pieces of a text: stretches of an Indian script, and the rest. */
const pieces = (s: string) => s.split(/([\u0900-\u097f\u0980-\u09ff\u0b80-\u0bff\u0c00-\u0c7f\u200c\u200d]+)/).filter(Boolean)

export type ReportAssets = { body: Uint8Array; bold: Uint8Array; serif: Uint8Array; logo: Uint8Array; cover: Uint8Array; scripts?: Partial<Record<Script, Uint8Array>>; /** The same scripts in the weight of running text; a name alone doesn't need it. */ regular?: Partial<Record<Script, Uint8Array>> }
/** The language a translated report is written in, and its words for what the designer itself adds. */
export type Language = { tag: string; script: Script; say: (text: string, values?: Record<string, string | number>) => string }
/** Letters of these scripts are wider or taller than Latin ones of the same size. */
const SCALE: Record<Script, number> = { devanagari: 1, bengali: 1, telugu: 0.94, tamil: 0.88 }
/** `text`: the names and places of the report, to know which scripts it needs. `language`: the script a whole report is written in. */
export async function loadReportAssets(text: string, language?: Script): Promise<ReportAssets> {
  const get = async (url: string) => {
    const r = await fetch(url)
    if (!r.ok) throw new Error("Couldn't load the fonts and pictures of the report. Please try again.")
    return new Uint8Array(await r.arrayBuffer())
  }
  const font = (name: string) => get(`/fonts/report/${name}`)
  const needed = [...new Set([...scriptsIn(text), ...(language ? [language] : [])])]
  const running = language ? font(`noto-${language}-regular.ttf`) : undefined
  const [body, bold, serif, logo, cover, ...scripts] = await Promise.all([font("inter-regular.ttf"), font("inter-semibold.ttf"), font("lora-semibold.ttf"), font("logo-small.png"), get("/images/report-cover.jpg"), ...needed.map(async (k) => [k, await font(`noto-${k}.ttf`)] as const)])
  return { body, bold, serif, logo, cover, scripts: Object.fromEntries(scripts), ...(language && running && { regular: { [language]: await running } }) }
}

type Pt = readonly [number, number]
/** The North Indian chart on a square of 400: each house's outline, the middle for its planets, and the place of the sign's number. */
const HOUSE: { poly: Pt[]; mid: Pt; sign: Pt; edge?: 1 | -1 }[] = [
  { poly: [[200, 0], [300, 100], [200, 200], [100, 100]], mid: [200, 95], sign: [200, 180] },
  { poly: [[0, 0], [200, 0], [100, 100]], mid: [100, 34], sign: [100, 86], edge: 1 },
  { poly: [[0, 0], [100, 100], [0, 200]], mid: [36, 100], sign: [86, 100] },
  { poly: [[0, 200], [100, 100], [200, 200], [100, 300]], mid: [96, 200], sign: [180, 200] },
  { poly: [[0, 200], [100, 300], [0, 400]], mid: [36, 300], sign: [86, 300] },
  { poly: [[0, 400], [100, 300], [200, 400]], mid: [100, 366], sign: [100, 314], edge: -1 },
  { poly: [[200, 400], [100, 300], [200, 200], [300, 300]], mid: [200, 305], sign: [200, 220] },
  { poly: [[200, 400], [300, 300], [400, 400]], mid: [300, 366], sign: [300, 314], edge: -1 },
  { poly: [[400, 400], [300, 300], [400, 200]], mid: [364, 300], sign: [314, 300] },
  { poly: [[400, 200], [300, 300], [200, 200], [300, 100]], mid: [304, 200], sign: [220, 200] },
  { poly: [[400, 200], [300, 100], [400, 0]], mid: [364, 100], sign: [314, 100] },
  { poly: [[400, 0], [300, 100], [200, 0]], mid: [300, 34], sign: [300, 86], edge: 1 },
]
/** Where planets go in a house: rows along the flat triangles, stacks elsewhere, two columns when a diamond is full. */
function places(h: (typeof HOUSE)[number], n: number): { at: Pt[]; size: number } {
  const size = n <= 3 ? 24 : n <= 5 ? 20 : 17
  if (h.edge) {
    const perRow = n <= 4 ? n : Math.ceil(n / 2)
    return { size: n <= 4 ? 21 : 17, at: Array.from({ length: n }, (_, k) => { const row = Math.floor(k / perRow); const inRow = Math.min(perRow, n - row * perRow); return [h.mid[0] + ((k % perRow) - (inRow - 1) / 2) * (n <= 3 ? 42 : n === 4 ? 34 : 29), h.mid[1] - (n > perRow ? 10 : 0) * h.edge! + row * 21 * h.edge!] as Pt }) }
  }
  const wide = h.poly.length === 4
  if (wide && n > 3) { const half = Math.ceil(n / 2); return { size, at: Array.from({ length: n }, (_, k) => [h.mid[0] + (k < half ? -20 : 20), h.mid[1] + ((k % half) - (half - 1) / 2) * (size + 3)] as Pt) } }
  return { size, at: Array.from({ length: n }, (_, k) => [h.mid[0], h.mid[1] + (k - (n - 1) / 2) * (size + 1)] as Pt) }
}

/** The same for a translated chart, whose names differ in length: the largest size at which every name keeps clear of its neighbours and the lines. Widths are for size 1. */
function placesFor(h: (typeof HOUSE)[number], names: { name: number; all: number }[]): { at: Pt[]; size: number } {
  const n = names.length
  const flat = !!h.edge
  const side = !flat && h.poly.length === 3
  const right = h.mid[0] > 200
  for (let size = flat ? 21 : 24; ; size -= 0.5) {
    const gap = size * 0.32
    const line = size * (flat ? 1.12 : 1.08)
    const long = (row: number[]) => row.reduce((a, i) => a + names[i].all * size, (row.length - 1) * gap)
    for (const perRow of flat ? [n, Math.ceil(n / 2), Math.ceil(n / 3)] : side || n <= 3 ? [1] : [2]) {
      const rows = Array.from({ length: Math.ceil(n / perRow) }, (_, r) => names.map((_, i) => i).slice(r * perRow, (r + 1) * perRow))
      const tall = rows.length * line
      const from = flat ? Math.max(7, 35 - tall / 2) : -tall / 2
      // How far a row's further edge is from the outer line (flat houses) or from the middle (the others), and the room that leaves.
      const far = rows.map((_, r) => (flat ? from + (r + 1) * line : Math.max(Math.abs(from + r * line), Math.abs(from + (r + 1) * line))))
      const room = far.map((e) => (side ? Math.min(66, 92 - e) : 188 - 2 * e))
      const fits = rows.every((row, r) => long(row) <= room[r]) && (!flat || from + tall <= 74)
      if (!fits && size > 8) continue
      const at: Pt[] = []
      rows.forEach((row, r) => {
        const mid = side ? (right ? 400 - Math.min(36, 5 + room[r] / 2) : Math.min(36, 5 + room[r] / 2)) : h.mid[0]
        const down = from + (r + 0.5) * line
        let x = mid - long(row) / 2
        for (const i of row) {
          at[i] = [x + (names[i].name * size) / 2, flat ? (h.edge === 1 ? down : 400 - down) : h.mid[1] + down]
          x += names[i].all * size + gap
        }
      })
      return { at, size }
    }
  }
}

export async function drawReport(report: ReportDoc, assets: ReportAssets, onProgress?: (share: number, pages: number) => void | Promise<void>, language?: Language): Promise<Uint8Array> {
  /** English is drawn with its words as they are. */
  const say = language?.say ?? ((text: string, values: Record<string, string | number> = {}) => text.replace(/\{(\w+)\}/g, (all, k) => String(values[k] ?? all)))
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const indic = new Map<Script, { strong: PDFFont; plain: PDFFont }>()
  for (const [k, bytes] of Object.entries(assets.scripts ?? {})) {
    const strong = await pdf.embedFont(bytes, { subset: true })
    const regular = assets.regular?.[k as Script]
    indic.set(k as Script, { strong, plain: regular ? await pdf.embedFont(regular, { subset: true }) : strong })
  }
  /** A full stop (danda) after a number or bracket stands alone, and then belongs to the language of the report. */
  const scriptFor = (piece: string) => scriptOf(piece) ?? (language && /^[\u0964\u0965]+$/.test(piece) ? language.script : undefined)
  const known = (piece: string) => { const k = scriptFor(piece); return !!k && indic.has(k) }
  const clean = (s: string) => pieces(s.replace(/\u2212/g, "-")).map((p) => (known(p) ? p : plain(p))).join("")
  /** A name in a script that none of the fonts has is left out rather than printed as question marks. */
  const printable = (s: string) => {
    const t = s.trim().replace(/\u2212/g, "-")
    return t && clean(t) === t ? t : ""
  }
  const person = printable(report.person)
  pdf.setTitle(person ? `${report.title}: ${person}` : report.title, { showInWindowTitleBar: true })
  pdf.setAuthor("Kalyan")
  pdf.setCreator("Kalyan")
  pdf.setSubject(say("Vedic astrology report"))
  pdf.setLanguage(language?.tag ?? "en")
  const [body, bold, serif, logo] = await Promise.all([pdf.embedFont(assets.body, { subset: true }), pdf.embedFont(assets.bold, { subset: true }), pdf.embedFont(assets.serif, { subset: true }), pdf.embedPng(assets.logo)])

  // ---- Words in Indian scripts are joined first (shaper.ts) and then written with their own font, sign by sign.
  // Their text goes along, for readers that search or read aloud. Each is worked out once.
  const words = new Map<PDFFont, Map<string, Run>>()
  const scriptFont = (piece: string, font: PDFFont) => indic.get(scriptFor(piece)!)![font === body ? "plain" : "strong"]
  const scale = (piece: string) => (language ? SCALE[scriptFor(piece)!] : 1)
  const word = (text: string, font: PDFFont) => {
    const own = scriptFont(text, font)
    const seen = words.get(own) ?? words.set(own, new Map()).get(own)!
    let run = seen.get(text)
    if (!run) seen.set(text, (run = shape(own, text)))
    return run
  }

  // ---- Measuring. The same words come up again and again, so their widths are remembered.
  const widths = new Map<PDFFont, Map<string, number>>([[body, new Map()], [bold, new Map()], [serif, new Map()]])
  const wide = (text: string, font: PDFFont, size: number) => {
    const seen = widths.get(font)!
    let w = seen.get(text)
    if (w === undefined) seen.set(text, (w = pieces(text).reduce((a, p) => a + (known(p) ? (word(p, font).width * scale(p)) / 10 : font.widthOfTextAtSize(p, 100)), 0)))
    return (w * size) / 100
  }
  const wrap = (raw: string, font: PDFFont, size: number, width: number) => {
    const out: string[] = []
    const gap = wide(" ", font, size)
    let row = ""
    let used = 0
    for (const word of clean(raw).split(/\s+/).filter(Boolean)) {
      const w = wide(word, font, size)
      if (row && used + gap + w > width) {
        out.push(row)
        row = word
        used = w
      } else {
        used += (row ? gap : 0) + w
        row = row ? `${row} ${word}` : word
      }
    }
    return row ? [...out, row] : out
  }

  /** The size at which a text stays inside a width. Only translated reports need it: English was laid out to fit. */
  const fit = (text: string, font: PDFFont, size: number, width: number) => (language ? Math.max(size * 0.62, Math.min(size, (size * width) / Math.max(1, wide(clean(text), font, size)))) : size)
  /** The same for the longest word of a text that may take several lines. */
  const fitWords = (text: string, font: PDFFont, size: number, width: number) => (language ? Math.min(size, ...text.split(/\s+/).filter(Boolean).map((x) => fit(x, font, size, width))) : size)

  const spoken = (text: string) => pdf.context.obj({ ActualText: PDFHexString.fromText(text) }).toString()

  // ---- Pages
  const round = (n: number) => Math.round(n * 100) / 100
  const fonts = new Map<PDFFont, PDFName>([[body, PDFName.of("Body")], [bold, PDFName.of("Bold")], [serif, PDFName.of("Title")]])
  for (const [k, f] of indic) (fonts.set(f.strong, PDFName.of(`${k}Strong`)), f.plain !== f.strong && fonts.set(f.plain, PDFName.of(`${k}Plain`)))
  const fontName = (on: PDFPage, font: PDFFont) => {
    const name = fonts.get(font)!
    if (!on.node.normalizedEntries().Font.has(name)) on.node.setFontDictionary(name, font.ref)
    return name
  }
  let page: PDFPage = pdf.addPage([W, H])
  let y = TOP
  let chapter = ""
  type Place = { page: PDFPage; top: number }
  const starts: Place[] = []
  const subs: (Place & { title: string })[][] = []
  const names = new Map<PDFPage, string>()
  const next = () => {
    page = pdf.addPage([W, H])
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: PAPER })
    names.set(page, chapter)
    y = TOP
  }
  const room = (need: number) => {
    if (y - need < BOTTOM) next()
  }
  const put = (raw: string, x: number, base: number, { font = body, size = 9.6, color = BODY, at = 0, on = page }: { font?: PDFFont; size?: number; color?: Colour; at?: 0 | 0.5 | 1; on?: PDFPage } = {}) => {
    const text = clean(raw)
    let from = x - (at ? wide(text, font, size) * at : 0)
    // Written directly: pdf-lib's own drawText names the font anew every time, which made the files several times larger.
    for (const p of pieces(text)) {
      if (known(p)) {
        const own = scriptFont(p, font)
        const real = size * scale(p)
        on.pushOperators(PDFOperator.of("BDC" as PDFOperatorNames, [PDFName.of("Span"), spoken(p)]), beginText(), setFillingColor(color), setFontAndSize(fontName(on, own), real), moveText(round(from), round(base)))
        for (const part of word(p, font).parts) on.pushOperators(...(part.rise ? [setTextRise(round((part.rise * real) / 1000))] : []), PDFOperator.of("TJ" as PDFOperatorNames, [part.show]), ...(part.rise ? [setTextRise(0)] : []))
        on.pushOperators(endText(), endMarkedContent())
      } else on.pushOperators(beginText(), setFillingColor(color), setFontAndSize(fontName(on, font), size), moveText(round(from), round(base)), showText(font.encodeText(p)), endText())
      from += wide(p, font, size)
    }
  }
  const lines = (list: string[], x: number, size: number, lead: number, font: PDFFont, color: Colour) => {
    for (const l of list) {
      room(lead)
      put(l, x, y - size, { font, size, color })
      y -= lead
    }
  }
  const poly = (pts: Pt[], x: number, top: number, k: number, fill: Colour | undefined, edge: Colour, width: number) =>
    page.drawSvgPath(`M ${pts.map((p) => `${(p[0] * k).toFixed(2)} ${(p[1] * k).toFixed(2)}`).join(" L ")} Z`, { x, y: top, color: fill, borderColor: edge, borderWidth: width })

  /** A chart with its top left corner at (x, top). */
  const chart = (f: ChartFigure, x: number, top: number, size: number) => {
    const k = size / 400
    page.drawRectangle({ x, y: top - size, width: size, height: size, color: WHITE, borderColor: GOLD, borderWidth: Math.max(0.9, 2.4 * k) })
    HOUSE.forEach((h, i) => {
      const sign = (f.ascendant + i) % 12
      poly(h.poly, x, top, k, i === 0 ? CREAM : undefined, LEAF, Math.max(0.5, 1.1 * k))
      const num = Math.max(5, 14 * k)
      put(String(sign + 1), x + h.sign[0] * k, top - h.sign[1] * k - num * 0.36, { size: num, color: SOFT, at: 0.5 })
      const inside = PLANET_IDS.filter((id) => f.signs[id] === sign)
      const back = (id: string) => !!f.retrograde?.includes(id as PlanetId)
      const spot = language ? placesFor(h, inside.map((id) => { const name = wide(say(PLANET_ABBR[id]), bold, 1); return { name, all: name + (back(id) ? wide(say("R"), bold, 0.55) + 0.05 : 0) } })) : places(h, inside.length)
      if (i === 0) put(say("Asc"), x + 200 * k, top - (inside.length ? 30 : 100) * k - 4 * k, { font: bold, size: Math.max(4.6, 14 * k), color: GOLD, at: 0.5 })
      inside.forEach((id, n) => {
        const s = spot.size * k
        const cx = x + spot.at[n][0] * k
        const base = top - (spot.at[n][1] + (i === 0 ? 8 : 0)) * k - s * 0.36
        put(say(PLANET_ABBR[id]), cx, base, { font: bold, size: s, color: hex(PLANET_COLORS[id as PlanetId]), at: 0.5 })
        // A small raised R marks a retrograde planet.
        if (f.retrograde?.includes(id)) put(say("R"), cx + wide(say(PLANET_ABBR[id]), bold, s) / 2 + 0.6, base + s * 0.42, { font: bold, size: s * 0.55, color: SOFT })
      })
    })
  }

  const square = (counts: Record<number, number>, x: number, top: number, size: number) => {
    const c = size / 3
    ;[[4, 9, 2], [3, 5, 7], [8, 1, 6]].forEach((row, r) => row.forEach((n, i) => {
      const many = counts[n] ?? 0
      page.drawRectangle({ x: x + i * c, y: top - (r + 1) * c, width: c, height: c, color: many ? CREAM : WHITE, borderColor: LEAF, borderWidth: 1 })
      const text = many ? String(n).repeat(Math.min(many, 5)) : String(n)
      const size2 = many > 3 ? c * 0.2 : many > 1 ? c * 0.28 : c * 0.38
      put(text, x + (i + 0.5) * c, top - (r + 0.5) * c - size2 * 0.34, { font: serif, size: size2, color: many ? RED : LINE, at: 0.5 })
      put(many ? (many === 1 ? say("once") : say("{n} times", { n: many })) : say("missing"), x + (i + 0.5) * c, top - (r + 1) * c + 6, { size: Math.max(6, c * 0.1), color: SOFT, at: 0.5 })
    }))
  }

  // ---- Blocks
  const table = (b: Extract<Block, { type: "table" }>) => {
    const size = b.head.length > 9 ? 7.6 : 8.4
    const lead = size + 3.2
    const pad = b.head.length > 9 ? 3.5 : 6
    const total = b.widths.reduce((a, x) => a + x, 0)
    const cols = b.widths.map((w) => (w / total) * FULL)
    const left = cols.map((_, i) => M + cols.slice(0, i).reduce((a, x) => a + x, 0))
    const right = new Set(b.right)
    /** Each cell with its own size, so that a long word stays in its column. */
    const cells = (row: string[], font: PDFFont) => row.map((t, i) => { const s = fitWords(t, font, size, cols[i] - 2 * pad); return Object.assign(wrap(t, font, s, cols[i] - 2 * pad), { size: s }) })
    const draw = (row: (string[] & { size: number })[], font: PDFFont, color: Colour, fill?: Colour) => {
      const h = Math.max(1, ...row.map((c) => c.length)) * lead + 7
      if (fill) page.drawRectangle({ x: M, y: y - h, width: FULL, height: h, color: fill })
      row.forEach((c, i) => c.forEach((t, n) => put(t, right.has(i) ? left[i] + cols[i] - pad : left[i] + pad, y - 4 - size - n * lead, { font: font === body && (i === 0 || b.strong?.includes(i)) ? bold : font, size: c.size, color: font === body && i === 0 ? INK : color, at: right.has(i) ? 1 : 0 })))
      y -= h
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: LINE })
    }
    const head = cells(b.head, bold)
    const headHeight = Math.max(...head.map((c) => c.length)) * lead + 7
    room(headHeight + 40)
    draw(head, bold, WHITE, RED)
    b.rows.forEach((r, i) => {
      const row = cells(r, bold)
      const h = Math.max(1, ...row.map((c) => c.length)) * lead + 7
      if (y - h < BOTTOM) {
        next()
        draw(head, bold, WHITE, RED)
      }
      draw(row, body, BODY, i % 2 ? CREAM : undefined)
    })
    y -= 14
  }

  const measure = (b: Extract<Block, { type: "reading" }>, word = true) => {
    const tone = TONE[b.mark ?? "neutral"]
    const x = M + 14
    const width = FULL - 26
    const tag = word && tone.word ? wide(say(tone.word), bold, 7.4) + 12 : 0
    const title = wrap(b.title, bold, 10.6, width - tag - 8)
    const paras = b.paras.map((p) => wrap(p, body, 9.5, width))
    const labelled = (label: string, text: string | undefined) => (text ? wrap(`${label}: ${text}`, body, 8, width) : [])
    const small = [...labelled(say("In the chart"), b.because), ...labelled(say("Source"), b.source)]
    const height = 9 + title.length * 14 + paras.reduce((a, p) => a + p.length * 13.6 + 3, 0) + (small.length ? small.length * 11 + 3 : 0) + 7
    return { tone, x, tag, title, paras, small, height }
  }
  const reading = (b: Extract<Block, { type: "reading" }>, word = true) => {
    const { tone, x, tag, title, paras, small, height } = measure(b, word)
    // Kept whole when it fits on one page.
    if (y - height < BOTTOM) next()
    const top = y
    page.drawRectangle({ x: M, y: top - height, width: FULL, height, color: tone.fill })
    page.drawRectangle({ x: M, y: top - height, width: 3, height, color: tone.bar })
    if (tag) {
      page.drawRectangle({ x: W - M - 10 - tag, y: top - 22, width: tag, height: 13, color: WHITE, borderColor: tone.bar, borderWidth: 0.7 })
      put(say(tone.word), W - M - 10 - tag / 2, top - 18.4, { font: bold, size: 7.4, color: tone.bar, at: 0.5 })
    }
    y -= 9
    for (const t of title) (put(t, x, y - 10, { font: bold, size: 10.6, color: INK }), (y -= 14))
    for (const p of paras) {
      for (const t of p) (put(t, x, y - 10, { size: 9.5 }), (y -= 13.6))
      y -= 3
    }
    for (const t of small) (put(t, x, y - 8.5, { size: 8, color: SOFT }), (y -= 11))
    y = top - height - 9
  }

  const barColour = (b: Bar) => (b.color ? hex(b.color) : b.tone ? TONE[b.tone].bar : GOLD)
  /** About how high a table is, so that a short one isn't cut in two. */
  const tableHeight = (b: Block | undefined) => (b?.type === "table" && b.rows.length <= 13 ? 34 + b.rows.length * 19 : 0)
  const draw = (b: Block, after?: Block) => {
    switch (b.type) {
      case "heading":
        // Never left alone at the foot of a page.
        room(Math.max(70, 31 + (after?.type === "reading" ? measure(after).height : tableHeight(after))))
        y -= 6
        subs.at(-1)?.push({ title: b.text, page, top: y + 10 })
        put(b.text, M, y - 13, { font: serif, size: 13.5, color: RED })
        y -= 25
        break
      case "text":
        lines(wrap(b.text, body, b.soft ? 8.6 : 9.8, FULL), M, b.soft ? 8.6 : 9.8, b.soft ? 12.4 : 14.4, body, b.soft ? SOFT : BODY)
        y -= 9
        break
      case "bullets":
        for (const item of b.items) {
          const l = wrap(item, body, 9.6, FULL - 16)
          room(Math.min(l.length, 4) * 14)
          page.drawCircle({ x: M + 4, y: y - 6.4, size: 1.8, color: GOLD })
          lines(l, M + 16, 9.6, 14, body, BODY)
          y -= 3
        }
        y -= 8
        break
      case "facts": {
        const half = FULL / 2
        for (let i = 0; i < b.rows.length; i += 2) {
          const pair = b.rows.slice(i, i + 2).map(([k, v]) => [k, wrap(printable(v) || say("Written in another script"), bold, 9.2, half - 118)] as const)
          const h = Math.max(...pair.map((p) => p[1].length)) * 12.5 + 7
          room(h)
          pair.forEach(([k, v], n) => {
            put(k, M + n * half, y - 12, { size: fit(k, body, 8.6, 100), color: SOFT })
            v.forEach((t, m) => put(t, M + n * half + 106, y - 12 - m * 12.5, { font: bold, size: 9.2, color: INK }))
          })
          y -= h
          page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: LINE })
        }
        y -= 16
        break
      }
      case "table":
        room(tableHeight(b))
        table(b)
        break
      case "charts": {
        const gap = 18
        const size = b.perRow === 1 ? 260 : (FULL - gap * (b.perRow - 1)) / b.perRow
        for (let i = 0; i < b.charts.length; i += b.perRow) {
          room(size + 40)
          b.charts.slice(i, i + b.perRow).forEach((f, n) => {
            const x = b.perRow === 1 ? (W - size) / 2 : M + n * (size + gap)
            put(printable(f.title) || say("Chart"), x, y - (b.perRow === 3 ? 6 : 10), { font: bold, size: fit(f.title, bold, 9.2, f.note && b.perRow !== 3 ? size * 0.55 : size), color: INK })
            if (f.note) put(f.note, b.perRow === 3 ? x : x + size, y - (b.perRow === 3 ? 16 : 10), { size: fit(f.note, body, 7.4, b.perRow === 3 ? size : size * 0.42), color: SOFT, at: b.perRow === 3 ? 0 : 1 })
            chart(f, x, y - (b.perRow === 3 ? 21 : 16), size)
          })
          y -= size + (b.perRow === 3 ? 38 : 32)
        }
        break
      }
      case "bars": {
        const label = 112
        const track = FULL - label - 52
        const h = 19
        room(Math.min(b.bars.length * h + 12, 400))
        const top = y
        for (const bar of b.bars) {
          room(h)
          put(bar.label, M, y - 12, { font: bold, size: fit(bar.label, bold, 9, label - 6), color: INK })
          page.drawRectangle({ x: M + label, y: y - 14, width: track, height: 9, color: CREAM })
          page.drawRectangle({ x: M + label, y: y - 14, width: Math.max(1, (Math.min(bar.value, b.max) / b.max) * track), height: 9, color: barColour(bar) })
          put(bar.show, W - M, y - 12, { font: bold, size: 9, color: INK, at: 1 })
          y -= h
        }
        if (b.mark !== undefined && top > y) page.drawLine({ start: { x: M + label + (b.mark / b.max) * track, y: top }, end: { x: M + label + (b.mark / b.max) * track, y: y + 1 }, thickness: 1, color: INK, dashArray: [3, 2] })
        y -= 14
        break
      }
      case "columns": {
        const tall = 118
        room(tall + 46)
        const step = FULL / b.bars.length
        const base = y - tall - 16
        b.bars.forEach((bar, i) => {
          const h = Math.max(1, (bar.value / b.max) * tall)
          const mid = M + (i + 0.5) * step
          page.drawRectangle({ x: mid - 10, y: base, width: 20, height: h, color: barColour(bar) })
          put(bar.show, mid, base + h + 4, { font: bold, size: 8.4, color: INK, at: 0.5 })
          put(bar.label, mid, base - 12, { size: 8.4, color: SOFT, at: 0.5 })
        })
        page.drawLine({ start: { x: M, y: base }, end: { x: W - M, y: base }, thickness: 0.7, color: LINE })
        put(say("House"), M, base - 24, { size: 7.6, color: SOFT })
        y = base - 38
        break
      }
      case "timeline": {
        room(58)
        const from = Date.parse(b.spans[0].start)
        const all = Date.parse(b.spans[b.spans.length - 1].end) - from
        b.spans.forEach((s) => {
          const x = M + ((Date.parse(s.start) - from) / all) * FULL
          const w = ((Date.parse(s.end) - Date.parse(s.start)) / all) * FULL
          page.drawRectangle({ x, y: y - 26, width: Math.max(1, w - 1.5), height: 20, color: hex(s.color) })
          const fits = wide(s.label, bold, 7.6) < w - 5
          const short = s.short ?? s.label.slice(0, 2)
          put(fits ? s.label : short, x + (w - 1.5) / 2, y - 18.6, { font: bold, size: wide(short, bold, 7.6) < w - 2 ? 7.6 : 5, color: WHITE, at: 0.5 })
          if (s.now) {
            page.drawRectangle({ x, y: y - 31, width: Math.max(1, w - 1.5), height: 2.4, color: INK })
            put(say("Now"), x + (w - 1.5) / 2, y - 41, { font: bold, size: 7.6, color: INK, at: 0.5 })
          }
        })
        y -= 54
        break
      }
      case "reading":
        reading(b)
        break
      case "cards": {
        const w = (FULL - 14) / 2
        for (let i = 0; i < b.items.length; i += 2) {
          const pair = b.items.slice(i, i + 2).map((c) => ({ ...c, head: wrap(c.title, bold, 10, w - 24), body: wrap(c.text, body, 8.8, w - 24) }))
          const h = Math.max(...pair.map((c) => c.head.length * 13 + c.body.length * 12)) + 22
          room(h)
          pair.forEach((c, n) => {
            const x = M + n * (w + 14)
            const tone = TONE[c.mark ?? "neutral"]
            page.drawRectangle({ x, y: y - h + 4, width: w, height: h - 4, color: tone.fill })
            page.drawRectangle({ x, y: y - 2.5, width: w, height: 2.5, color: tone.bar })
            let at = y - 9
            for (const t of c.head) (put(t, x + 12, at - 9, { font: bold, size: 10, color: INK }), (at -= 13))
            at -= 2
            for (const t of c.body) (put(t, x + 12, at - 9, { size: 8.8 }), (at -= 12))
          })
          y -= h + 7
        }
        break
      }
      case "note":
        reading({ type: "reading", title: b.title ?? say("Please note"), mark: b.mark ?? "neutral", paras: [b.text] }, false)
        break
      case "square":
        room(214)
        square(b.counts, (W - 198) / 2, y - 2, 198)
        y -= 216
        break
    }
  }

  // ---- Cover
  // The Kalyan cover, exactly as it was designed: its picture is taken over as it is, and nothing is written on it.
  const art = await pdf.embedJpg(assets.cover)
  page.drawImage(art, { x: 0, y: 0, width: W, height: H })
  // ---- Title page
  page = pdf.addPage([W, H])
  {
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: RED })
    page.drawRectangle({ x: 20, y: 20, width: W - 40, height: H - 40, color: CREAM, borderColor: LEAF, borderWidth: 2.2 })
    page.drawRectangle({ x: 27, y: 27, width: W - 54, height: H - 54, borderColor: GOLD, borderWidth: 0.7 })
    const l = logo.scaleToFit(52, 52)
    page.drawImage(logo, { x: (W - l.width) / 2, y: H - 132, ...l })
    y = H - 172
    for (const t of wrap(report.title, serif, 32, FULL - 40)) (put(t, W / 2, y - 26, { font: serif, size: 32, color: RED, at: 0.5 }), (y -= 40))
    y -= 6
    for (const t of wrap(report.subtitle, body, 11, FULL - 90)) (put(t, W / 2, y - 11, { size: 11, color: BODY, at: 0.5 }), (y -= 17))
    const size = 270
    const top = Math.min(y - 34, H - 300)
    if ("chart" in report.cover) chart(report.cover.chart, (W - size) / 2, top, size)
    else square(report.cover.counts, (W - size) / 2, top, size)
    y = top - size - 48
    for (const t of wrap(person, serif, 22, FULL - 40).slice(0, 2)) (put(t, W / 2, y - 18, { font: serif, size: 22, color: INK, at: 0.5 }), (y -= 28))
    for (const t of wrap(printable(report.born), body, 10.5, FULL - 60).slice(0, 2)) (put(t, W / 2, y - 10, { size: 10.5, color: BODY, at: 0.5 }), (y -= 15))
    put(say("Made with Kalyan on {date}", { date: report.made }), W / 2, 48, { size: 8.6, color: SOFT, at: 0.5 })
  }

  // ---- Contents: kept free now, filled in when the page numbers are known.
  chapter = say("Contents")
  type Entry = { title: string; no?: number; at: () => Place }
  const entries: Entry[][] = [[]]
  let left = TOP - 56 - BOTTOM
  report.chapters.forEach((c, i) => {
    const heads = c.blocks.filter((b) => b.type === "heading").map((b) => b.text)
    const parts: Entry[] = [{ title: c.title, no: i + 1, at: () => starts[i] }, ...(heads.length > 1 ? heads.map((title, j): Entry => ({ title, at: () => subs[i][j] })) : [])]
    const need = parts.reduce((a, e) => a + (e.no ? 25 : 15), 0)
    // A chapter stays together with its sections.
    if (need > left && need < 400) (entries.push([]), (left = TOP - 56 - BOTTOM))
    for (const e of parts) {
      const h = e.no ? 25 : 15
      if (h > left) (entries.push([]), (left = TOP - 56 - BOTTOM))
      entries[entries.length - 1].push(e)
      left -= h
    }
  })
  const contents = entries.map(() => (next(), page))

  // ---- Chapters
  for (const [i, c] of report.chapters.entries()) {
    chapter = c.title
    // A new page, unless the chapter before it left more than half of its last page free.
    if (!i || y < H * 0.56) next()
    else y -= 26
    starts.push({ page, top: y === TOP ? H : y + 14 })
    subs.push([])
    put(say("Chapter {n}", { n: i + 1 }), M, y - 7, { font: bold, size: 8.4, color: GOLD })
    y -= 13
    for (const t of wrap(c.title, serif, 23, FULL)) (put(t, M, y - 20, { font: serif, size: 23, color: RED }), (y -= 29))
    page.drawRectangle({ x: M, y: y - 4, width: 46, height: 2.4, color: LEAF })
    y -= 20
    if (c.intro) {
      lines(wrap(c.intro, body, 10.2, FULL), M, 10.2, 15.4, body, SOFT)
      y -= 10
    }
    c.blocks.forEach((b, n) => draw(b, c.blocks[n + 1]))
    // Gives the browser a moment, so that the page stays alive and the progress is real.
    await onProgress?.((i + 1) / (report.chapters.length + 1), pdf.getPageCount())
  }

  // ---- Contents and page furniture
  const pages = pdf.getPages()
  const ctx = pdf.context
  const target = (s: Place) => ctx.obj([s.page.ref, "XYZ", null, round(s.top), null])
  const link = (on: PDFPage, rect: number[], to: Place, about: string) => on.node.addAnnot(ctx.register(ctx.obj({ Type: "Annot", Subtype: "Link", Rect: rect.map(round), Border: [0, 0, 0], Contents: PDFHexString.fromText(about), Dest: target(to) })))
  contents.forEach((p, k) => {
    page = p
    put(say(k ? "Contents, continued" : "Contents"), M, TOP - 20, { font: serif, size: 23, color: RED })
    p.drawRectangle({ x: M, y: TOP - 33, width: 46, height: 2.4, color: LEAF })
    let at = TOP - 60
    for (const e of entries[k]) {
      const place = e.at()
      const no = String(pages.indexOf(place.page) + 1)
      const [font, size, x, colour] = e.no ? ([bold, 10.8, M + 24, INK] as const) : ([body, 9.2, M + 38, SOFT] as const)
      // A longer translation is set smaller; only one that is far too long loses its end.
      const small = fit(e.title, font, size, FULL - 90)
      const title = wrap(e.title, font, small, FULL - 90 + (language ? 1 : 0))[0]
      if (e.no) (at -= 4, put(String(e.no), M, at, { font: bold, size: 9.4, color: GOLD }))
      put(title, x, at, { font, size: small, color: colour })
      put(no, W - M, at, { font, size, color: colour, at: 1 })
      const from = x + wide(title, font, small) + 8
      const to = W - M - wide(no, font, size) - 8
      if (to > from) p.drawLine({ start: { x: from, y: at + 2 }, end: { x: to, y: at + 2 }, thickness: 0.8, color: LINE, dashArray: [1, 3] })
      const h = e.no ? 21 : 15
      link(p, [M, at - 4.5, W - M, at - 4.5 + h], place, e.title)
      at -= h
    }
  })
  const mark = logo.scaleToFit(14, 14)
  pages.forEach((p, i) => {
    if (i < 2) return
    const head = { size: 7.8, color: SOFT, on: p }
    p.drawImage(logo, { x: M, y: H - 47, ...mark })
    put(report.title, M + 20, H - 43, { ...head, font: bold, color: RED })
    const running = names.get(p) ?? ""
    put(running, W - M, H - 43, { ...head, size: fit(running, body, head.size, FULL - 40 - wide(clean(report.title), bold, head.size)), at: 1 })
    p.drawLine({ start: { x: M, y: H - 54 }, end: { x: W - M, y: H - 54 }, thickness: 0.7, color: LEAF })
    p.drawLine({ start: { x: M, y: 44 }, end: { x: W - M, y: 44 }, thickness: 0.5, color: LINE })
    put(person ? say("Prepared for {name}", { name: person }) : "Kalyan", M, 31, head)
    if (!contents.includes(p)) {
      put(say("Contents"), W / 2, 31, { ...head, color: RED, at: 0.5 })
      link(p, [W / 2 - 34, 24, W / 2 + 34, 42], { page: contents[0], top: H }, say("Back to the contents"))
    }
    put(`${i + 1} / ${pages.length}`, W - M, 31, { ...head, font: bold, color: INK, at: 1 })
  })

  // ---- Bookmarks, for the side panel of a PDF reader: chapters, and their sections folded away under them
  type Leaf = { title: string; place: Place; below?: Leaf[] }
  const branch = (list: Leaf[], parent: PDFRef): [PDFRef, PDFRef] => {
    const refs = list.map(() => ctx.nextRef())
    list.forEach((leaf, i) => {
      const d = ctx.obj({ Title: PDFHexString.fromText(leaf.title), Parent: parent, Dest: target(leaf.place) }) as PDFDict
      if (i) d.set(PDFName.of("Prev"), refs[i - 1])
      if (i < refs.length - 1) d.set(PDFName.of("Next"), refs[i + 1])
      if (leaf.below?.length) {
        const [first, last] = branch(leaf.below, refs[i])
        d.set(PDFName.of("First"), first)
        d.set(PDFName.of("Last"), last)
        d.set(PDFName.of("Count"), PDFNumber.of(-leaf.below.length))
      }
      ctx.assign(refs[i], d)
    })
    return [refs[0], refs[refs.length - 1]]
  }
  const outline = ctx.nextRef()
  const [first, last] = branch(report.chapters.map((c, i) => ({ title: c.title, place: starts[i], below: subs[i].length > 1 ? subs[i].map((x) => ({ title: x.title, place: x })) : [] })), outline)
  ctx.assign(outline, ctx.obj({ Type: "Outlines", First: first, Last: last, Count: report.chapters.length }))
  pdf.catalog.set(PDFName.of("Outlines"), outline)
  pdf.catalog.set(PDFName.of("PageMode"), PDFName.of("UseOutlines"))
  // Fonts hold only the letters in use, and everything but the pictures is packed in compressed streams.
  const bytes = await pdf.save({ useObjectStreams: true })
  await onProgress?.(1, pages.length)
  return bytes
}
