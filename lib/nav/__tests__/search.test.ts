import { existsSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { NAV_MODULES, NAV_SECTIONS, STARTER_MODULES, fullLabel, moduleByHref, moduleForPath } from "../modules"
import { cleanSaved, frequentModules } from "../nav-store"
import { completion, editDistance, groupHits, searchModules } from "../search"

const top = (q: string) => searchModules(q)[0]?.item.href
const hrefs = (q: string) => searchModules(q).map((h) => h.item.href)

describe("navigation list", () => {
  it("links each module once, to a page that exists", () => {
    expect(new Set(NAV_MODULES.map((m) => m.href)).size).toBe(NAV_MODULES.length)
    for (const m of NAV_MODULES) expect(existsSync(path.join(process.cwd(), "app", m.href, "page.tsx")), m.href).toBe(true)
    for (const href of STARTER_MODULES) expect(moduleByHref(href)).toBeDefined()
  })

  it("holds astrology modules only", () => {
    for (const m of NAV_MODULES) expect(m.href).not.toMatch(/^\/(store|research|education|settings|privacy|terms|contact|cart|profile)/i)
  })

  it("matches pages to modules", () => {
    expect(moduleForPath("/dasha/yogini")?.label).toBe("Yogini Dasha")
    expect(moduleForPath("/match-making/MatchMakingReport")?.href).toBe("/match-making")
    expect(moduleForPath("/store")).toBeUndefined()
  })
})

describe("search", () => {
  it("finds every module by its own name", () => {
    for (const m of NAV_MODULES) {
      expect(top(m.label), m.label).toBe(m.href)
      expect(top(fullLabel(m)), fullLabel(m)).toBe(m.href)
    }
  })

  it.each([
    ["d9", "/charts/d9"],
    ["D-9", "/charts/d9"],
    ["d 10", "/charts/d10"],
    ["d1", "/charts/d1"],
    ["60", "/charts/d60"],
    ["nav", "/charts/d9"],
    ["vim", "/dasha/vimshottari"],
    ["panch", "/panchang"],
  ])("partial and code: %s", (q, href) => expect(top(q)).toBe(href))

  it.each([
    ["manglik", "/charts/yogas"],
    ["sade sati", "/calculations/transits"],
    ["sadesati", "/calculations/transits"],
    ["gochar", "/calculations/transits"],
    ["guna milan", "/match-making"],
    ["career", "/charts/d10"],
    ["marriage chart", "/charts/d9"],
    ["career chart", "/charts/d10"],
    ["rahu kaal", "/panchang"],
    ["choghadiya", "/muhurta"],
    ["muntha", "/dasha/varshphal"],
    ["gulika", "/calculations/shadow-planets"],
    ["my saved kundli", "/KundliCloud"],
    ["nakshatra", "/charts/planets"],
  ])("aliases and topics: %s", (q, href) => expect(top(q)).toBe(href))

  it.each([
    ["navmasa", "/charts/d9"],
    ["navamsha", "/charts/d9"],
    ["vimshotari", "/dasha/vimshottari"],
    ["vimsottri", "/dasha/vimshottari"],
    ["asthakavarga", "/calculations/ashtakavarga"],
    ["panchnag", "/panchang"],
    ["shadbla", "/calculations/shadbala"],
    ["mahurat", "/muhurta"],
    ["mach making", "/match-making"],
    ["trasnits", "/calculations/transits"],
    ["dashbord", "/dashboard"],
  ])("typos and spellings: %s", (q, href) => expect(top(q)).toBe(href))

  it("returns nothing for blanks, symbols and nonsense", () => {
    for (const q of ["", "   ", "!!!", "xqzwv", "bracelet", "perfume"]) expect(hrefs(q), q).toEqual([])
  })

  it("groups by category with the best hit first", () => {
    const groups = groupHits(searchModules("dasha"))
    expect(groups[0].section.id).toBe("dasha")
    expect(groups.flatMap((g) => g.hits)).toHaveLength(searchModules("dasha").length)
    expect(NAV_SECTIONS.map((s) => s.id)).toEqual(expect.arrayContaining(groups.map((g) => g.section.id)))
  })

  it("lets habit break ties but not beat a clearly better match", () => {
    const usual = hrefs("dasha")
    const other = usual.find((h) => h === "/dasha/chara")!
    expect(searchModules("dasha", { [other]: 50 }).findIndex((h) => h.item.href === other)).toBeLessThan(usual.indexOf(other))
    expect(searchModules("navamsa", { "/charts/d12": 500 })[0].item.href).toBe("/charts/d9")
  })

  it("completes what is being typed", () => {
    expect(completion("nava", moduleByHref("/charts/d9"))).toBe("msa")
    expect(completion("D9 n", moduleByHref("/charts/d9"))).toBe("avamsa")
    expect(completion("gun", moduleByHref("/match-making"))).toBe("a milan")
    expect(completion("zz", moduleByHref("/charts/d9"))).toBe("")
  })

  it("stays fast", () => {
    searchModules("warm up")
    const start = performance.now()
    for (let i = 0; i < 200; i++) searchModules("vimshotari dasha")
    expect((performance.now() - start) / 200).toBeLessThan(5)
  })

  it("measures edits, counting a swap as one", () => {
    expect(editDistance("panchnag", "panchang", 2)).toBe(1)
    expect(editDistance("abc", "xyz", 1)).toBe(2)
  })
})

describe("saved navigation data", () => {
  it("drops anything unusable", () => {
    expect(cleanSaved("junk")).toEqual({ collapsed: null, openSections: {}, recent: [], visits: {} })
    expect(cleanSaved({ collapsed: "yes", recent: ["/charts/d9", "/store", 4], visits: { "/muhurta": 3, "/gone": 9, "/panchang": "x" }, openSections: { dasha: true, kundli: 1 } })).toEqual({
      collapsed: null,
      openSections: { dasha: true },
      recent: ["/charts/d9"],
      visits: { "/muhurta": 3 },
    })
  })

  it("ranks modules by use and ignores one-off visits", () => {
    expect(frequentModules({ "/panchang": 2, "/muhurta": 7, "/dasha": 1 })).toEqual(["/muhurta", "/panchang"])
  })
})
