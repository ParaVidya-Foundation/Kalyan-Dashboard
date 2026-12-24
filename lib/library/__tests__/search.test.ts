import { describe, expect, it } from "vitest"
import { fold, LIBRARY, letterOf } from "@/lib/library"
import { searchLibrary } from "@/lib/library/search"

const top = (q: string, f = {}) => searchLibrary(q, f)[0]?.entry.slug

describe("library search", () => {
  it("finds a heading exactly, first", () => {
    expect(top("Navamsha")).toBe("navamsha")
    expect(top("lagna")).toBe("lagna")
    expect(top("Rohini")).toBe("rohini")
  })

  it("ignores diacritics and common transliteration variants", () => {
    expect(top("navāṃśa")).toBe("navamsha")
    expect(top("navamsa")).toBe("navamsha")
    expect(top("Navansh")).toBe("navamsha")
    expect(top("shadbala")).toBe("shadbala")
    expect(top("Sadbala")).toBe("shadbala")
    expect(top("Aswini")).toBe("ashwini")
    expect(top("Moola")).toBe("mula")
    expect(top("Vimsottari")).toBe("vimshottari-dasha")
  })

  it("sends a specialised name to its own entry", () => {
    expect(top("Ruchaka")).toBe("ruchaka-yoga")
    expect(top("Sarvashtakavarga")).toBe("sarvashtakavarga")
    expect(top("Ashtama Shani")).toBe("ashtama-shani")
    expect(top("sub lord")).toBe("sub-lord")
    expect(top("solar return")).toBe("varsha-pravesha")
    expect(top("Amavasya")).toBe("amavasya")
  })

  it("finds English names, codes and aliases", () => {
    expect(top("ascendant")).toBe("lagna")
    expect(top("D10")).toBe("dashamsha")
    expect(top("d-9")).toBe("navamsha")
    expect(top("Manglik")).toBe("mangal-dosha")
    expect(top("exaltation")).toBe("uchcha")
    expect(top("Saturn")).toBe("shani")
    expect(top("Guna Milan")).toBe("ashtakoota")
    expect(searchLibrary("Manglik")[0].via).toBe("Manglik")
  })

  it("tolerates a typo in a name", () => {
    expect(top("navamshaa")).toBe("navamsha")
    expect(top("Gajakesri")).toBe("gajakesari-yoga")
  })

  it("matches words in the text when no name matches, with every word required", () => {
    const hits = searchLibrary("spouse marriage").map((h) => h.entry.slug)
    expect(hits).toContain("house-7")
    expect(hits.length).toBeGreaterThan(0)
    expect(searchLibrary("zzzzqqq")).toEqual([])
  })

  it("filters by category, level, status and letter", () => {
    const yogas = searchLibrary("", { category: "yogas" })
    expect(yogas.length).toBeGreaterThan(5)
    expect(yogas.every((h) => h.entry.category === "yogas")).toBe(true)
    expect(searchLibrary("", { level: "advanced" }).every((h) => h.entry.level === "advanced")).toBe(true)
    expect(searchLibrary("", { status: "uncertain" }).every((h) => h.entry.status === "uncertain")).toBe(true)
    const n = searchLibrary("", { letter: "N" })
    expect(n.length).toBeGreaterThan(0)
    expect(n.every((h) => letterOf(h.entry) === "N")).toBe(true)
    const inGrahas = searchLibrary("navamsha", { category: "grahas" })
    expect(inGrahas.every((h) => h.entry.category === "grahas")).toBe(true)
    expect(inGrahas.map((h) => h.entry.slug)).not.toContain("navamsha")
  })

  it("lists everything alphabetically for an empty query", () => {
    const all = searchLibrary("")
    expect(all.length).toBe(LIBRARY.entries.length)
    const terms = all.map((h) => h.entry.term)
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b, "en")))
  })

  it("files every entry under a letter of the A–Z bar", () => {
    expect(LIBRARY.entries.filter((e) => !/^[A-Z]$/.test(letterOf(e))).map((e) => e.term)).toEqual([])
  })

  it("folds spellings to one form", () => {
    expect(fold("Śaṣṭhyaṃśa")).toBe(fold("Shashtyamsha"))
    expect(fold("Vaara")).toBe(fold("Vara"))
    expect(fold("Swati")).toBe(fold("Svati"))
  })
})
