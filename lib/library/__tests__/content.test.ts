import { existsSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { CATEGORIES, ENTRIES, RAW_ENTRIES, SOURCES, entrySchema, linkedSlugs, parseLinks, LIBRARY, backlinks, mergeOverrides, buildLibrary, fold } from "@/lib/library"
import { ENRICHMENT } from "@/lib/library/content/enrich"
import { NAV_MODULES } from "@/lib/nav/modules"

describe("library content", () => {
  it("every entry passes the schema", () => {
    const bad = RAW_ENTRIES.map((e) => [e.slug, entrySchema.safeParse(e)] as const).filter(([, r]) => !r.success).map(([slug, r]) => `${slug}: ${r.error?.issues.map((i) => `${i.path.join(".")} ${i.message}`).join(", ")}`)
    expect(bad).toEqual([])
    expect(ENTRIES.length).toBe(RAW_ENTRIES.length)
  })

  it("is a substantial initial database covering every category", () => {
    expect(ENTRIES.length).toBeGreaterThanOrEqual(180)
    for (const c of CATEGORIES) expect(ENTRIES.filter((e) => e.category === c.id).length, c.id).toBeGreaterThanOrEqual(c.id === "prashna" ? 1 : 2)
    // The complete families.
    expect(ENTRIES.filter((e) => e.category === "nakshatras" && e.tags.includes("nakshatra")).length).toBe(27)
    expect(ENTRIES.filter((e) => e.category === "rashis" && e.tags.includes("sign")).length).toBe(12)
    expect(ENTRIES.filter((e) => e.category === "bhavas" && /^house-\d+$/.test(e.slug)).length).toBe(12)
    expect(ENTRIES.filter((e) => e.category === "grahas" && e.tags.some((t) => t === "planet" || t === "node")).length).toBe(9)
  })

  it("has unique slugs, and no alias that points two ways", () => {
    const slugs = RAW_ENTRIES.map((e) => e.slug)
    expect(slugs.filter((s, i) => slugs.indexOf(s) !== i)).toEqual([])
  })

  it("every [[link]] and related slug resolves", () => {
    const broken = ENTRIES.flatMap((e) => [...linkedSlugs(e), ...e.related].filter((s) => !LIBRARY.bySlug.has(s)).map((s) => `${e.slug} → ${s}`))
    expect(broken).toEqual([])
  })

  it("no entry lists itself as related, and every entry is reachable from another", () => {
    expect(ENTRIES.filter((e) => e.related.includes(e.slug)).map((e) => e.slug)).toEqual([])
    const orphans = ENTRIES.filter((e) => backlinks(e.slug).length === 0).map((e) => e.slug)
    expect(orphans).toEqual([])
  })

  it("every reference names a known source, and none claims a check nobody made", () => {
    const ids = new Set(SOURCES.map((s) => s.id))
    expect(ENTRIES.flatMap((e) => e.references.filter((r) => !ids.has(r.source)).map((r) => `${e.slug} → ${r.source}`))).toEqual([])
    // "Checked" means a locator was compared with the cited edition, so it must name a chapter.
    expect(ENTRIES.flatMap((e) => e.references.filter((r) => r.checked && !r.chapter).map((r) => `${e.slug} → ${r.source}`))).toEqual([])
    // Every entry cites something.
    expect(ENTRIES.filter((e) => e.references.length === 0).map((e) => e.slug)).toEqual([])
    // No entry claims review: none has been reviewed by an astrologer yet.
    expect(ENTRIES.filter((e) => e.status === "reviewed").map((e) => e.slug)).toEqual([])
  })

  it("enrichment only touches entries that exist, and no name belongs to two entries", () => {
    const slugs = new Set(RAW_ENTRIES.map((e) => e.slug))
    expect(Object.keys(ENRICHMENT).filter((s) => !slugs.has(s))).toEqual([])
    const terms = new Map(ENTRIES.map((e) => [fold(e.term), e.slug]))
    expect(ENTRIES.flatMap((e) => e.aliases.filter((a) => terms.has(fold(a)) && terms.get(fold(a)) !== e.slug).map((a) => `${e.slug}: ${a} is ${terms.get(fold(a))}`))).toEqual([])
    const owner = new Map<string, string>()
    const shared: string[] = []
    for (const e of ENTRIES) for (const a of new Set(e.aliases.map(fold))) {
      if (owner.has(a)) shared.push(`${a}: ${owner.get(a)}, ${e.slug}`)
      owner.set(a, e.slug)
    }
    expect(shared).toEqual([])
  })

  it("infotips are short, plain text", () => {
    expect(ENTRIES.filter((e) => /\[\[/.test(e.short)).map((e) => e.slug)).toEqual([])
    expect(ENTRIES.filter((e) => e.short.length > 240).map((e) => e.slug)).toEqual([])
  })

  it("entries marked uncertain say what is uncertain", () => {
    expect(ENTRIES.filter((e) => e.status === "uncertain" && !e.traditions && !e.caution).map((e) => e.slug)).toEqual([])
  })

  it("tool links point at real pages", () => {
    const hrefs = new Set(NAV_MODULES.map((m) => m.href))
    const bad = ENTRIES.filter((e) => e.tool && !hrefs.has(e.tool) && !existsSync(`app${e.tool}/page.tsx`)).map((e) => `${e.slug} → ${e.tool}`)
    expect(bad).toEqual([])
  })

  it("agrees with the engine's tables", () => {
    const fact = (slug: string, label: string) => LIBRARY.bySlug.get(slug)!.facts.find(([l]) => l === label)?.[1]
    expect(fact("surya", "Exaltation")).toBe("Mesha, deepest at 10°")
    expect(fact("shani", "Debilitation")).toBe("Mesha, deepest at 20°")
    expect(fact("rohini", "Lord")).toBe("Moon")
    expect(fact("ashwini", "Span")).toMatch(/^0°00′ – 13°20′/)
    expect(fact("revati", "Span")).toMatch(/346°40′ – 360°00′/)
    expect(fact("mesha", "Exalted here")).toBe("Sun (10°)")
    expect(fact("kumbha", "Moolatrikona here")).toBe("Saturn 0°–20°")
    expect(fact("navamsha", "Parts per sign")).toBe("9")
  })
})

describe("link parsing", () => {
  it("splits text into runs and links, labels defaulting to the term", () => {
    expect(parseLinks("See [[lagna]] and [[house-7|the 7th]].")).toEqual([
      { text: "See " },
      { slug: "lagna", label: "Lagna" },
      { text: " and " },
      { slug: "house-7", label: "the 7th" },
      { text: "." },
    ])
    expect(parseLinks("plain")).toEqual([{ text: "plain" }])
  })
})

describe("overrides", () => {
  it("replace, add and hide entries by slug", () => {
    const base = ENTRIES.slice(0, 3)
    const changed = { ...base[0], short: "Changed." }
    const added = { ...base[1], slug: "brand-new", term: "Brand new" }
    const merged = mergeOverrides(base, [{ entry: changed }, { entry: added }, { entry: base[2], hidden: true }])
    const lib = buildLibrary(merged)
    expect(lib.bySlug.get(base[0].slug)!.short).toBe("Changed.")
    expect(lib.bySlug.has("brand-new")).toBe(true)
    expect(lib.bySlug.has(base[2].slug)).toBe(false)
  })
})
