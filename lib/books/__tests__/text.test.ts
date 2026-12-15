import { describe, expect, it } from "vitest"
import { chunkPages, cleanPages, foldText, looksReadable, toKeywords, type RawPage } from "../text"

const body = "The lord of the house gives good results when it is strong and well placed in the chart."
const words = ["river", "temple", "garden", "lantern", "mountain", "orchard", "harbour", "meadow", "desert", "valley"]
const unique = (n: number) => `On the road to the ${words[n % 10]} and the ${words[(n * 3 + 1) % 10]} ${words[(n >> 1) % 10]} the traveller rests.`
/** Lines that no other page has, so none of them looks like a running header. */
const prose = (n: number) => [0, 1, 2, 3, 4].map((i) => unique(n * 5 + i)).join("\n")
const book = (count: number, text: (n: number) => string): RawPage[] => Array.from({ length: count }, (_, i) => ({ no: i + 1, text: text(i + 1) }))

describe("foldText", () => {
  it("writes Sanskrit letters the common English way", () => {
    expect(foldText("Bṛhat Parāśara Horā Śāstra")).toBe("brihat parashara hora shastra")
    expect(foldText("Kṛṣṇa")).toBe("krishna")
  })
})

describe("looksReadable", () => {
  it("accepts prose and rejects empty or scrambled text", () => {
    expect(looksReadable(body)).toBe(true)
    expect(looksReadable("12 34")).toBe(false)
    expect(looksReadable("�x1 q#7 zz% kl; 9@ trw bq; xx1 ## vv2 pq% mn7")).toBe(false)
  })
  it("accepts Hindi", () => expect(looksReadable("सूर्य पहले भाव में हो तो जातक तेजस्वी और साहसी होता है और नाम कमाता है")).toBe(true))
})

describe("cleanPages", () => {
  it("removes running headers and page numbers and finds the printed page", () => {
    const pages = cleanPages(book(20, (n) => `${n > 4 ? n - 4 : ""}\nPLANETS AND SIGNS\n${unique(n)}\n${unique(n + 7)}`))
    expect(pages[10].lines.join(" ")).not.toMatch(/PLANETS AND SIGNS|^7 /)
    expect(pages[10].lines.join(" ")).toContain(unique(11))
    expect(pages[10].label).toBe("7")
    // The cover has no printed number to claim.
    expect(pages[0].label).toBeNull()
  })
  it("removes running headers that OCR misread", () => {
    const pages = cleanPages(book(20, (n) => `${n === 11 ? "OH. 1I.] BBIHAT JATAEA. 11" : `CH. 2.] BRIHAT JATAKA. ${n}`}\n${unique(n)}\n${unique(n + 7)}`))
    expect(pages[10].lines[0]).toBe(unique(11))
  })
  it("keeps a chapter heading that resembles the running header", () => {
    const pages = cleanPages(book(20, (n) => `${n === 11 ? "CHAPTER III." : `CHAPTER II THE PLANETS ${n}`}\n${unique(n)}\n${unique(n + 7)}`))
    expect(pages[10].lines[0]).toBe("CHAPTER III.")
  })
  it("gives each half of a scanned spread its own printed page but the same file page", () => {
    const pages = cleanPages(book(8, (n) => `${2 * n}\n${body}\f${2 * n + 1}\n${body}`))
    expect(pages.slice(6, 8).map((p) => [p.no, p.label])).toEqual([[4, "8"], [4, "9"]])
  })
  it("follows the printed numbers where a scan repeats pages, and claims none in between", () => {
    // File pages 11 and 12 are extra; 12 and 13 have no readable number.
    const pages = cleanPages(book(24, (n) => `${n === 12 || n === 13 ? "" : n <= 10 ? n : n - 2}\n${prose(n)}`))
    expect([9, 14, 20].map((n) => pages[n - 1].label)).toEqual(["9", "12", "18"])
    expect(pages[12].label === null || pages[12].label === "11").toBe(true)
  })
  it("claims no printed page when the numbers do not agree", () => {
    const pages = cleanPages(book(10, (n) => `${(n * 37) % 101}\n${body}`))
    expect(pages.every((p) => p.label === null)).toBe(true)
  })
})

describe("chunkPages", () => {
  const chunk = (pages: RawPage[]) => chunkPages(cleanPages(pages))

  it("keeps chapters apart and records pages", () => {
    const chunks = chunk([
      { no: 1, text: `CHAPTER I\nThe Planets\n\n${body} ${body}` },
      { no: 2, text: `${body}\n\nCh. 2. Remedies from Birth\n${body}` },
    ])
    expect(chunks.map((c) => [c.chapter, c.pageStart, c.pageEnd])).toEqual([["CHAPTER I: The Planets", 1, 2], ["Chapter 2: Remedies from Birth", 2, 2]])
  })
  it("does not take a table of contents, or a sentence that mentions a chapter, for a chapter", () => {
    const chunks = chunk([
      { no: 1, text: "Ch. 1. The Creation\nCh. 2. The Signs\nCh. 3. The Houses\nCh. 4. The Lords" },
      { no: 2, text: `Ch. 1. The Creation\n${body}\nChapter 4 has shown how the lords behave.\n${body}` },
    ])
    expect(chunks.at(-1)!.chapter).toBe("Chapter 1: The Creation")
    expect(chunks.filter((c) => c.pageStart === 2).every((c) => c.chapter === "Chapter 1: The Creation")).toBe(true)
  })
  // All of these came from the 1885 Brihat Jataka scan.
  it("does not take a page header for a chapter", () => {
    const chunks = chunk([{ no: 1, text: `CHAPTER XII.\nOn Yogas\n${prose(1)}` }, { no: 2, text: `CH. 18.1 . BRIHAT JATAKA. 141\n${prose(2)}` }, { no: 3, text: `CH. 18.] OTHER JATAKA\n${prose(3)}` }])
    expect(new Set(chunks.map((c) => c.chapter))).toEqual(new Set(["CHAPTER XII: On Yogas"]))
  })
  it("does not take a reference at the start of a line for a chapter", () => {
    const chunks = chunk([{ no: 1, text: `Co. CHAPTER IV:\nOn Conception\n${prose(1)}\nThis is shown in stanza 4,\nChapter II.\n${prose(2)}` }])
    expect(new Set(chunks.map((c) => c.chapter))).toEqual(new Set(["CHAPTER IV: On Conception"]))
  })
  it("shows no chapter number that OCR misread", () => {
    const chapters = (headings: string[]) => chunk(headings.map((h, i) => ({ no: i + 1, text: `${h}\n${prose(i)}` }))).map((c) => c.chapter)
    expect(chapters(["CHAPTEB I.\nOn Signs", "CHAPTER IL\nOn Planets", "CHAPTER III.\nOn Births"])).toEqual(["CHAPTER I: On Signs", "On Planets", "CHAPTER III: On Births"])
    expect(chapters(["CHAPTER IX.\nOn Vargas", "CHAPTER XL\nOn Kings", "CHAPTER XI.\nOn Yogas"])).toEqual(["CHAPTER IX: On Vargas", "On Kings", "CHAPTER XI: On Yogas"])
  })
  it("cites a range when a chapter heading was missed", () => {
    const chunks = chunk(["CHAPTER V.\nOn Birth", "CHAPTER VII.\nOn Length of Life"].map((h, i) => ({ no: i + 1, text: `${h}\n${prose(i)}` })))
    expect(chunks.map((c) => c.chapter)).toEqual(["CHAPTER V\u2013VI", "CHAPTER VII: On Length of Life"])
  })
  it("keeps the chapter across a page of tables", () => {
    const table = "Sun ........ 48\nMoon ....... 49\nMars ....... 39\nMercury .... 54"
    const chunks = chunk([{ no: 1, text: `CHAPTER IX.\nOn Vargas\n${prose(1)}` }, { no: 2, text: `${table}\n${prose(2)}` }, { no: 3, text: prose(3) }])
    expect(new Set(chunks.map((c) => c.chapter))).toEqual(new Set(["CHAPTER IX: On Vargas"]))
  })
  it("loses no sentence, overlaps neighbours and respects the size limit", () => {
    const sentences = Array.from({ length: 120 }, (_, i) => `Sentence number ${i} says that the Moon moves through the sky each night.`)
    const chunks = chunk([{ no: 1, text: sentences.slice(0, 60).join("\n") }, { no: 2, text: sentences.slice(60).join("\n") }])
    for (const s of sentences) expect(chunks.some((c) => c.content.includes(s))).toBe(true)
    expect(Math.max(...chunks.map((c) => c.content.length))).toBeLessThanOrEqual(1600)
    const last = chunks[0].content.split(". ").at(-1)!
    expect(chunks[1].content).toContain(last)
  })
  it("joins words hyphenated at a line end", () => expect(chunk([{ no: 1, text: "The astro-\nloger studies the birth chart with great care every day." }])[0].content).toContain("astrologer"))
})

describe("toKeywords", () => {
  it("drops question words and symbols, and matches both spellings of Sanskrit words", () => {
    expect(toKeywords("What is the Lagna?")).toBe("is the lagn")
    expect(toKeywords("Yog yoga Yoga")).toBe("yog")
    expect(toKeywords("Sun in the seventh house, llth house")).toBe("sun in the 7th house 11th")
    expect(toKeywords("colour favours hour four")).toBe("color favors hour four")
    expect(toKeywords(`"Mars" -Moon & Śani!`)).toBe("mars moon shani")
  })
})
