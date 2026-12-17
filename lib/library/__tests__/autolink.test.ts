import { describe, expect, it } from "vitest"
import { LIBRARY, ENTRIES } from "@/lib/library"
import { autoLink } from "@/lib/library/autolink"

const links = (text: string, skip?: string[]) => autoLink(text, LIBRARY.matcher, new Set(skip)).flatMap((p) => ("slug" in p ? [`${p.label}>${p.slug}`] : []))

describe("auto-linking terms in plain text", () => {
  it("finds terms and English names, whole words only, case-insensitive", () => {
    expect(links("Jupiter and the Moon are benefics; JUPITER again.")).toEqual(["Jupiter>guru", "Moon>chandra"])
    expect(links("the Lagna and the lagna")).toEqual(["Lagna>lagna"])
    expect(links("Lagnas")).toEqual([])
  })
  it("prefers the longest name and skips generic words and the entry itself", () => {
    expect(links("Vimshottari dasha")).toEqual(["Vimshottari dasha>vimshottari-dasha"])
    expect(links("a sign of strength")).toEqual([])
    expect(links("Rahu kalam and Lagna", ["lagna"]).some((l) => l.endsWith(">lagna"))).toBe(false)
  })
  it("every slug it can produce exists", () => {
    for (const slug of new Set(LIBRARY.matcher.slugOf.values())) expect(LIBRARY.bySlug.has(slug)).toBe(true)
    expect(LIBRARY.matcher.slugOf.size).toBeGreaterThan(ENTRIES.length)
  })
})
