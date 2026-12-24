import { readFileSync } from "node:fs"
import fontkit from "@pdf-lib/fontkit"
import { PDFDocument } from "pdf-lib"
import { describe, expect, it } from "vitest"
import { shape } from "../shaper"

/** A font with nothing drawn yet: what was drawn before must not matter, so each test starts afresh. */
async function open(file: string) {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const font = await pdf.embedFont(new Uint8Array(readFileSync(`public/fonts/report/${file}.ttf`)), { subset: true })
  const { font: inside, glyphIdMap } = (font as unknown as { embedder: { font: { glyphForCodePoint: (c: number) => { id: number } }; glyphIdMap: Map<number, number> } }).embedder
  const written = (text: string) => shape(font, text).parts.map((p) => `${p.rise}:${p.show.toString()}`).join(" ")
  return { font, written, width: (text: string) => Math.round(shape(font, text).width), used: (letter: string) => glyphIdMap.has(inside.glyphForCodePoint(letter.codePointAt(0)!).id) }
}
const FONTS = ["devanagari", "bengali", "telugu", "tamil"].flatMap((s) => [`noto-${s}`, `noto-${s}-regular`])

describe("joining the letters of Indian scripts", () => {
  // The places were compared with what a browser draws, sign by sign, for every syllable of the report texts (2026-12-24).
  it("puts the sign below in Chandra under its letter", async () => {
    const f = await open("noto-bengali")
    expect(f.width("চন্দ্র")).toBe(f.width("চ") + f.width("ন্দ্র"))
    const parts = shape(f.font, "ন্দ্র").parts
    // Its last sign goes down, and to its place under the letter, counted from the sign before it.
    expect(parts.at(-1)!.rise).toBeLessThan(0)
    expect(Number(/^\[ (-?\d+) /.exec(parts.at(-1)!.show.toString())?.[1])).toBe(-205)
  })

  it("draws a word the same whatever came before it", async () => {
    const fresh = await open("noto-bengali")
    const later = await open("noto-bengali")
    for (const w of ["উত্তরাষাঢ়া", "বিষয়", "পড়ুন"]) shape(later.font, w)
    for (const w of ["ঢুকতে", "যোগ", "ডান"]) expect(later.width(w), w).toBe(fresh.width(w))
  })

  it.each(FONTS)("writes no empty box or dotted circle with %s", async (file) => {
    const f = await open(file)
    const words = { devanagari: ["चंद्र", "ॲप", "ज्येष्ठा"], bengali: ["চন্দ্র", "নিষ্ক্রিয়", "উত্তরাষাঢ়া", "ঢুকতে"], telugu: ["మూన్‌స్టోన్", "సామర్థ్యం", "తత్త్వం"], tamil: ["ஸ்ரீ", "நட்சத்திரம்", "கொள்ளும்"] }[file.split("-")[1] as "tamil"]
    for (const w of words) expect(f.written(w), w).not.toMatch(/<0000>/)
    expect(f.used("\u25cc")).toBe(false)
  })
  it("leaves out the joiner, for which some fonts hold a box", async () => {
    const f = await open("noto-telugu-regular")
    expect(f.written("న్\u200c").match(/</g)).toHaveLength(f.written("న్").match(/</g)!.length)
  })
})
