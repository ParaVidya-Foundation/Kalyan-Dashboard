import { describe, expect, it } from "vitest"
import { cite, splitName } from "../cite"
import { draftSchema, isOrcid, webUrl } from "../types"

const paper = { title: "Moon & Mind: 50% of {cases}", authors: ["Dr. Asha Devi Test", "Bela Sample"], publishedAt: "2026-09-05T10:00:00Z", url: "https://example.test/p", version: 2, slug: "moon-mind", keywords: ["moon"], abstract: "Line one\nTY  - FAKE" }

describe("citations", () => {
  it("writes the styles in their usual form", () => {
    expect(cite("apa", paper)).toBe("Test, A. D., & Sample, B. (2026, September 5). Moon & Mind: 50% of {cases} (Version 2). KALYAN Research. https://example.test/p")
    expect(cite("mla", paper)).toBe("Test, Asha Devi, and Bela Sample. “Moon & Mind: 50% of {cases}.” KALYAN Research, version 2, 5 Sept. 2026, https://example.test/p.")
    expect(cite("chicago", paper)).toBe("Test, Asha Devi, and Bela Sample. “Moon & Mind: 50% of {cases}.” KALYAN Research, version 2. September 5, 2026. https://example.test/p.")
  })
  it("handles one, three and many authors", () => {
    expect(cite("mla", { ...paper, authors: ["Asha Test"] })).toMatch(/^Test, Asha\. “/)
    expect(cite("mla", { ...paper, authors: ["Asha Test", "B C", "D E"] })).toMatch(/^Test, Asha, et al\. “/)
    expect(cite("chicago", { ...paper, authors: ["Asha Test", "B C", "D E"] })).toMatch(/^Test, Asha, B C, and D E\. “/)
    expect(cite("apa", { ...paper, authors: ["Kalidasa"] })).toMatch(/^Kalidasa\. \(2026/)
  })
  it("escapes BibTeX, and a line break can't add a field to RIS", () => {
    const bib = cite("bibtex", paper)
    expect(bib).toMatch(/^@misc\{test2026moon,/)
    expect(bib).toContain("title = {{Moon \\& Mind: 50\\% of \\{cases\\}}}")
    expect(bib).toContain("author = {Test, Asha Devi and Sample, Bela}")
    const ris = cite("ris", paper).split("\r\n")
    expect(ris[0]).toBe("TY  - GEN")
    expect(ris.at(-1)).toBe("ER  - ")
    expect(ris.filter((l) => l.startsWith("TY")).length).toBe(1)
  })
  it("leaves titles out of names", () => expect(splitName("Prof. Dr. Asha Test")).toEqual({ family: "Test", given: "Asha" }))
})

describe("input", () => {
  it("checks ORCID's check digit", () => {
    // The example iD from ORCID's own documentation.
    expect([isOrcid("0000-0002-1825-0097"), isOrcid("0000-0002-1825-0098"), isOrcid("x")]).toEqual([true, false, false])
  })
  it("takes web addresses only", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "ftp://x.example", "x"]) expect(webUrl.safeParse(bad).success).toBe(false)
  })
  it("drops anything a draft may not set", () => {
    const draft = { title: "T", abstract: "", keywords: [], type: null, categories: [], tags: [], language: "en", licence: null, methodology: {}, references: [{ text: "Some book", doi: "https://doi.org/10.1234/ab" }], aiUsed: null, authors: [{ name: "A B" }] }
    const parsed = draftSchema.parse({ ...draft, status: "published", peerReviewed: true })
    expect(Object.keys(parsed)).not.toContain("status")
    expect(parsed.references[0].doi).toBe("10.1234/ab")
  })
})
