import fontkit from "@pdf-lib/fontkit"
import { PDFArray, PDFHexString, PDFNumber, type PDFFont } from "pdf-lib"

/**
 * Fontkit joins the letters of Indian scripts with one generator function that was compiled for a helper its package
 * doesn't bring along. This is that helper, as far as that one function needs it: run a step, hand out its value, go on.
 */
type Context = { prev: number; next: number | "end"; stop: () => void }
const runtime = {
  mark: <T,>(f: T) => f,
  wrap(step: (c: Context) => unknown) {
    let done = false
    const context: Context = { prev: 0, next: 0, stop: () => void (done = true) }
    const iterator = {
      next() {
        const value = done ? undefined : step(context)
        return { value: done ? undefined : value, done }
      },
      [Symbol.iterator]: () => iterator,
    }
    return iterator
  },
}
const world = globalThis as { regeneratorRuntime?: unknown }
world.regeneratorRuntime ??= runtime

type Glyph = { id: number; advanceWidth: number; codePoints: number[] }
type Opened = { unitsPerEm: number; layout: (text: string) => { glyphs: Glyph[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[] } }
/** What pdf-lib keeps for a font of which only the letters in use are stored. */
type Embedder = { font: Inside; subset: { includeGlyph: (g: Glyph) => number }; glyphs: Glyph[]; glyphIdMap: Map<number, number>; glyphCache: { invalidate: () => void } }
/** `ligatureID` and `ligatureComponent` say which joined letter a sign came from, and which piece of it. */
type Sign = { id: number; isMark: boolean; isMultiplied?: boolean; ligatureID?: number | null; ligatureComponent?: number | null }
type Rules = { filter?: Set<number> }
type Coverage = { version: number; glyphs?: number[]; rangeRecords?: { start: number; end: number }[] }
type Steps = {
  match: (from: number, wanted: unknown[], fits: unknown, found?: number[]) => unknown
  applyLookups: (rules: unknown, signs: Sign[], places: unknown) => void
  applyAnchor?: (mark: unknown, base: unknown, at: number) => void
  glyphIterator?: { options?: Rules; shouldIgnore: (this: { options?: Rules }, g: Sign) => boolean }
  table?: { lookupList: { length: number; get: (i: number) => { flags: Rules; markFilteringSet?: number | null } } }
}
type Inside = Opened & { getGlyph: (id: number, letters?: number[]) => Glyph | null; GDEF?: { markGlyphSetsDef?: { coverage: Coverage[] } }; _layoutEngine?: { engine?: { GSUBProcessor?: Steps; GPOSProcessor?: Steps } } }
/** A joined word, ready to be written: signs at one height, with the shifts between them. Widths are in thousandths of the size. */
export type Run = { width: number; parts: { show: PDFArray; rise: number }[] }

const signsOf = (c: Coverage) => new Set(c.version === 1 ? c.glyphs : c.rangeRecords?.flatMap((r) => Array.from({ length: r.end - r.start + 1 }, (_, i) => r.start + i)))

/** Five things fontkit gets wrong for Indian scripts, put right for one font. */
function mend(font: Inside) {
  // Fontkit keeps each sign with the letters it first stood for. After one "ঢ়", every plain "ঢ" was taken for that pair and the word fell apart.
  const kept = font.getGlyph
  font.getGlyph = function (id, letters) {
    const g = kept.call(this, id, letters)
    return g && letters?.length && String(g.codePoints) !== String(letters) ? (Object.create(g, { codePoints: { value: letters } }) as Glyph) : g
  }
  // The steps exist only after a first word.
  font.layout("\u0915\u0995\u0c15\u0b95")
  const engine = font._layoutEngine?.engine
  // A font may say "no fixed place" for a sign on a letter. Fontkit stops with an error there; the sign should just keep its usual place.
  const marks = engine?.GPOSProcessor
  const place = marks?.applyAnchor
  if (marks && place) marks.applyAnchor = function (mark, base, at) { if (base) place.call(this, mark, base, at) }
  // A rule names the letters before a sign from the nearest to the farthest. Fontkit reads them the other way round.
  for (const steps of [engine?.GSUBProcessor, marks]) {
    if (!steps) continue
    const match = steps.match
    steps.match = function (from, wanted, fits, found) { return match.call(this, from, from < 0 ? [...wanted].reverse() : wanted, fits, found) }
  }
  // Before signs are placed, two notes about where they came from need correcting; both follow what browsers do.
  if (marks) {
    const put = marks.applyLookups
    marks.applyLookups = function (rules, signs, places) {
      signs.forEach((g, i) => {
        // Letters that joined into a sign below aren't a letter with places of its own, so what stood between them belongs to no piece.
        if (g.isMark && g.ligatureID && !g.ligatureComponent) {
          const from = g.ligatureID
          for (const s of signs) if (s.ligatureID === from) s.ligatureID = s.ligatureComponent = null
        }
        // A letter split into pieces carries signs on its first piece, but after a sign the next piece starts afresh.
        if (g.isMultiplied && g.ligatureComponent && !g.isMark && signs[i - 1]?.isMark) g.ligatureComponent = 0
      })
      put.call(this, rules, signs, places)
    }
  }
  // Many joining rules hold only for some signs and look past the others (OpenType's mark filtering sets). Fontkit reads which, but
  // doesn't use it: the Bengali "ndra" of Chandra, for one, came apart.
  const sets = font.GDEF?.markGlyphSetsDef?.coverage.map(signsOf)
  for (const steps of sets ? [engine?.GSUBProcessor, marks] : []) {
    const list = steps?.table?.lookupList
    for (let i = 0; list && i < list.length; i++) {
      const rule = list.get(i)
      if (rule.markFilteringSet != null) rule.flags.filter = sets![rule.markFilteringSet]
    }
    const walk = steps?.glyphIterator && (Object.getPrototypeOf(steps.glyphIterator) as NonNullable<Steps["glyphIterator"]>)
    if (!walk || walked.has(walk)) continue
    walked.add(walk)
    const skip = walk.shouldIgnore
    walk.shouldIgnore = function (g) { return skip.call(this, g) || (!!this.options?.filter && g.isMark && !this.options.filter.has(g.id)) }
  }
}
const walked = new WeakSet<object>()
const ready = new WeakSet<object>()
/**
 * Joins the letters of a word and notes every sign for the font that goes into the file. pdf-lib's own encodeText joins them too,
 * but forgets where signs above and below a letter belong.
 */
export function shape(pdfFont: PDFFont, text: string): Run {
  const e = (pdfFont as unknown as { embedder: Embedder }).embedder
  const { font } = e
  if (!ready.has(font)) {
    mend(font)
    ready.add(font)
  }
  const { glyphs, positions } = font.layout(text)
  const k = 1000 / font.unitsPerEm
  const parts: Run["parts"] = []
  let width = 0
  let owed = 0
  glyphs.forEach((g, i) => {
    // Joiners only steer the letters around them. Fontkit turns them into spaces of no width, and a font without a space draws a box.
    if (!positions[i].xAdvance && String(g.codePoints) === "32") {
      owed += positions[i].xAdvance
      width += positions[i].xAdvance * k
      return
    }
    const id = e.subset.includeGlyph(g)
    // What the file gives when its text is copied: the plainest letters this sign stood for.
    if (!e.glyphs[id - 1] || g.codePoints.length < e.glyphs[id - 1].codePoints.length) e.glyphs[id - 1] = g
    e.glyphIdMap.set(g.id, id)
    const at = positions[i]
    const rise = Math.round(at.yOffset * k)
    if (parts.at(-1)?.rise !== rise) parts.push({ show: PDFArray.withContext(pdfFont.doc.context), rise })
    const { show } = parts.at(-1)!
    const shift = Math.round((owed + at.xOffset) * k)
    if (shift) show.push(PDFNumber.of(-shift))
    show.push(PDFHexString.of(id.toString(16).padStart(4, "0")))
    owed = at.xAdvance - g.advanceWidth - at.xOffset
    width += at.xAdvance * k
  })
  e.glyphCache.invalidate()
  return { width, parts }
}
export { fontkit }
