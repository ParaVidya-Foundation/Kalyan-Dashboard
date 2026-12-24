import { alignSutras, correct, readNumbered } from "../connectors/numbered"
import { splitVerse } from "@/lib/scripture/sanskrit"
import { verseExists } from "@/lib/scripture/refs"
import { existsSync } from "node:fs"
import { describe, expect, it, vi } from "vitest"
import { EDITIONS, LINKS, SOURCES, WORKS } from "../catalog"
import { readCommentary, readVerses } from "../connectors/gita-json"
import { readParallels, readTranslation } from "../connectors/visvarupa"
import { fileReader, toRows } from "../import"

const verses = JSON.stringify([
  { id: 2, chapter_number: 1, verse_number: 2, text: "दूसरा श्लोक\n\n।।1.2।।" },
  { id: 1, chapter_number: 1, verse_number: 1, text: "धृतराष्ट्र उवाच\n\nपहला श्लोक।\n\nउत्तरार्ध।।1.1।।" },
  { id: 3, chapter_number: 1, verse_number: 3, text: "तीसरा।।1.4।।" },
])
const comment = (verse_id: number, description: string, authorName = "A") => ({ verse_id, description, authorName, lang: "sanskrit" })

describe("the Gita Initiative's files", () => {
  it("reads verses in order and reports a wrong number instead of hiding it", () => {
    const { passages, warnings } = readVerses(verses)
    expect(passages.map((p) => p.address)).toEqual(["1.1", "1.2", "1.3"])
    expect(passages[0].content).toBe("धृतराष्ट्र उवाच\nपहला श्लोक।\nउत्तरार्ध॥")
    expect(warnings).toEqual(["1.3: the source prints the number 1.4 in this verse."])
  })
  it("keeps a joint comment once, skips notes that there is none, and does not mix teachers", () => {
    const text = "।।1.1 1.2।। एक साथ दोनों पर भाष्य लिखा है।"
    const { passages } = readCommentary(verses, JSON.stringify([comment(1, text), comment(2, text), comment(3, "।।1.3।। Sri X did not comment on this sloka."), comment(3, "किसी और का भाष्य यहाँ है।", "B")]), "A")
    expect(passages).toEqual([{ chapter: 1, address: "1.1-2", verses: ["1.1", "1.2"], content: "एक साथ दोनों पर भाष्य लिखा है।" }])
    expect(() => readCommentary(verses, "[]", "A")).toThrow("no commentary")
  })
})

it("reads Viśvarūpa's translation and parallels", () => {
  expect(readTranslation('{"en":"To  work\\nalone","locus":"bg:2.47"}\n', "bg").passages[0]).toMatchObject({ address: "2.47", content: "To work alone" })
  expect(() => readTranslation('{"en":"x","locus":"up:1.1"}', "bg")).toThrow()
  const line = (s: string, t: string) => JSON.stringify({ s, t, p: "PARALLEL", coverage: 0.636 })
  expect(readParallels([line("bg:2.19", "up:katha.1.2.19"), line("up:katha.1.3.10", "bg:3.42"), line("bg:1.1", "mbh:6.23")].join("\n"), "bg").map((l) => [l.verse, l.toWork, l.toVerse])).toEqual([["2.19", "katha-upanishad", "1.2.19"], ["3.42", "katha-upanishad", "1.3.10"]])
})

it("refuses a source file that changed", async () => {
  vi.stubGlobal("fetch", async () => new Response("something else"))
  await expect(fileReader("node_modules/.none")({ url: "https://example.org/a.json", sha256: "0".repeat(64) })).rejects.toThrow("has changed since it was checked")
  vi.unstubAllGlobals()
})

it("refuses the same address twice", () => {
  const p = { chapter: 1, address: "1.1", verses: ["1.1"], content: "Text" }
  expect(() => toRows({ kind: "translation", language: "en" }, [p, p])).toThrow("twice")
})

describe("the catalogue", () => {
  it("names a source and a work for every edition, and never stores from a source that forbids it", () => {
    for (const [key, e] of Object.entries(EDITIONS)) {
      expect(SOURCES[e.source]?.use, key).toBe("store")
      expect(WORKS[e.work], key).toBeTruthy()
      expect(e.kind === "commentary", key).toBe(!!e.author)
      // A school is recorded only for commentaries, and only when it is certain.
      if (e.school) expect(e.kind, key).toBe("commentary")
      for (const f of e.files) expect(f.sha256, key).toMatch(/^[0-9a-f]{64}$/)
    }
    for (const l of LINKS) expect(l.file.sha256).toMatch(/^[0-9a-f]{64}$/)
  })
  it("says what is missing for every work without text", () => {
    for (const [slug, w] of Object.entries(WORKS)) if (!Object.values(EDITIONS).some((e) => e.work === slug)) expect(w.gap, slug).not.toBe("")
  })
})

// The real files, where `pnpm scripture sync` has fetched them.
describe.skipIf(!existsSync(".scripture-cache"))("the real Gita", () => {
  const read = fileReader(".scripture-cache")
  const all = (WORKS["bhagavad-gita"].chapters as number[]).flatMap((n, c) => Array.from({ length: n }, (_, i) => `${c + 1}.${i + 1}`))
  it("has all 701 verses, each once", async () => expect((await EDITIONS["gita-sanskrit"].load(read)).passages.map((p) => p.address)).toEqual(all))
  it("places Shankara's commentary on every verse, with the printed page", async () => {
    const { passages, warnings } = await EDITIONS["gita-shankara-en"].load(read)
    const covered = new Set(passages.flatMap((p) => p.verses))
    expect(all.filter((v) => !covered.has(v))).toEqual(["13.1"])
    expect(warnings.length).toBeLessThan(35)
    const rows = toRows(EDITIONS["gita-shankara-en"], passages)
    const famous = rows.find((r) => r.verses.includes("2.47"))!
    expect(famous.content).toMatch(/^Thy concern is with action alone/)
    expect(famous.page).toMatch(/^5[45]/)
  }, 30_000)
})

describe("numbered books", () => {
  it("follows the numbers, keeps pages and drops footnotes, headings and other numbers", () => {
    const text = "First Khanda\n⟦5⟧\n1. One[3].\n12. not a verse\n2. Two goes ⟦6⟧on.\nSecond Khanda\n1. Three."
    const { passages } = readNumbered(text, { shape: [[2, 1]], heading: /Khanda$/ })
    expect(passages.map((p) => [p.address, p.content, p.pages])).toEqual([["1.1.1", "One. 12. not a verse", [{ at: 0, page: "5" }]], ["1.1.2", "Two goes on.", [{ at: 0, page: "5" }, { at: 9, page: "6" }]], ["1.2.1", "Three.", [{ at: 0, page: "6" }]]])
  })
  it("refuses a book with other verses than expected", () => {
    expect(() => readNumbered("1. One\n2. Two", { shape: [3] })).toThrow("ends at 2, expected 3")
    expect(() => correct("5 The", "6 The", "6. The")).toThrow()
  })
  it("refuses to join two short sections into one", () => {
    const text = "First Khanda\n1. a\n2. b\nSecond Khanda\n1. c\n2. d\n3. e\n4. f"
    expect(() => readNumbered(text, { shape: [[4]], heading: /Khanda$/ })).toThrow("ends at 2, expected 4")
  })
  it("keeps the lines of a poem", () => {
    const poem = Array.from({ length: 60 }, (_, i) => `Line number ${i} of the song.`).join("\n")
    const parts = splitVerse(poem, 300)
    expect(parts.length).toBeGreaterThan(3)
    expect(parts.join("\n")).toBe(poem)
  })
  it("gives a sutra the place of the one with the same words", () => {
    const main = new Map([["1.1.1", "the enquiry into Brahman"], ["1.1.2", "origin of this world"], ["1.1.3", "because scripture teaches this"]])
    const other = new Map([["1.1.1", "the enquiry into Brahman then"], ["1.1.2", "because scripture teaches this"], ["1.1.3", "entirely different reading"]])
    const { passages, warnings } = alignSutras([...other].map(([address, content]) => ({ chapter: 1, address, verses: [address], content })), other, main)
    expect(passages.map((p) => p.verses[0])).toEqual(["1.1.1", "1.1.3", "1.1.3"])
    expect(warnings).toHaveLength(1)
  })
})

describe.skipIf(!existsSync(".scripture-cache"))("the real books", () => {
  const read = fileReader(".scripture-cache")
  const at = async (key: string, address: string) => (await EDITIONS[key].load(read)).passages.find((p) => p.address === address)?.content ?? ""
  it.each([
    ["katha-muller-en", "1.3.15", "He who has perceived that which is without sound"], ["mundaka-muller-en", "3.1.1", "Two birds"], ["chandogya-muller-en", "6.8.7", "thou, O Svetaketu, art it"], ["chandogya-muller-en", "2.13.1-2", "Vâmadevya"], ["chandogya-muller-en", "2.14.1", "Rising, the sun"], ["chandogya-muller-en", "2.23.1", "branches of the law"], ["isha-muller-en", "18", "fullest praise!"],
    ["yoga-vivekananda-en", "2.29", "limbs of Yoga"], ["yoga-johnston-en", "2.5", "darkness of ignorance"], ["brahma-sutra-thibaut-en", "1.1.2", "origin"], ["ramayana-griffith-en", "1.1", "To sainted Nárad"], ["kena-paramananda-en", "1.2", "ear of the ear"],
  ])("%s %s", async (key, address, words) => expect(await at(key, address)).toContain(words))
  it("puts every piece on a verse that exists, with nothing left of the markup", async () => {
    for (const [key, e] of Object.entries(EDITIONS)) {
      const { passages } = await e.load(read)
      const { chapters } = WORKS[e.work]
      expect(new Set(passages.map((p) => p.address)).size, key).toBe(passages.length)
      expect(passages.flatMap((p) => p.verses).filter((v) => !verseExists(chapters!, v)), key).toEqual([])
      // The older Gita sources have such signs of their own.
      if (!key.startsWith("gita-")) expect(passages.filter((p) => /[⟦⟧<>]|\[\d+\]|FOOTNOTE|Gutenberg/.test(p.content)).map((p) => `${key} ${p.address}`)).toEqual([])
    }
  }, 60_000)
})
