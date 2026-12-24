import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { CLOSED, nextTip, placeTip, type TipEvent, type TipState } from "@/lib/library/infotip"
import { cleanLibrarySaved, MAX_RECENT } from "@/lib/library/store"
import { Term } from "@/components/education/library/term"
import { RichText } from "@/components/education/library/rich-text"
import { EntryArticle } from "@/components/education/library/entry-article"
import { LIBRARY } from "@/lib/library"
import { LibraryContext } from "@/components/education/library/library-ctx"
import type { ReactElement } from "react"

/** Server markup inside the library's pages, where the entries are available at once. */
const render = (el: ReactElement) => renderToStaticMarkup(<LibraryContext.Provider value={LIBRARY}>{el}</LibraryContext.Provider>)

const run = (events: TipEvent[], from: TipState = CLOSED) => events.reduce(nextTip, from)

describe("infotip behaviour", () => {
  it("desktop: pointing opens, moving away closes", () => {
    expect(run([{ type: "enter", pointer: "mouse" }])).toEqual({ open: true, pinned: false })
    expect(run([{ type: "enter", pointer: "mouse" }, { type: "leave", pointer: "mouse" }])).toEqual(CLOSED)
  })

  it("desktop: a click pins it, so moving away keeps it open; a second click closes", () => {
    const pinned = run([{ type: "enter", pointer: "mouse" }, { type: "click" }])
    expect(pinned).toEqual({ open: true, pinned: true })
    expect(run([{ type: "leave", pointer: "mouse" }], pinned)).toEqual(pinned)
    expect(run([{ type: "click" }], pinned)).toEqual(CLOSED)
  })

  it("touch: hover events around a tap are ignored; the tap opens, another tap or a tap elsewhere closes", () => {
    // Order a phone fires: pointerenter (touch), click, pointerleave (touch).
    const tapped = run([{ type: "enter", pointer: "touch" }, { type: "click" }, { type: "leave", pointer: "touch" }])
    expect(tapped).toEqual({ open: true, pinned: true })
    expect(run([{ type: "click" }], tapped)).toEqual(CLOSED)
    expect(run([{ type: "outside" }], tapped)).toEqual(CLOSED)
    expect(run([{ type: "enter", pointer: "touch" }])).toEqual(CLOSED)
  })

  it("a pen or trackpad pointing at a term opens it like a mouse", () => {
    expect(run([{ type: "enter", pointer: "pen" }])).toEqual({ open: true, pinned: false })
    expect(run([{ type: "enter", pointer: "" }])).toEqual({ open: true, pinned: false })
  })

  it("keyboard: focus opens, blur closes an unpinned tip, Escape always closes", () => {
    expect(run([{ type: "focus" }])).toEqual({ open: true, pinned: false })
    expect(run([{ type: "focus" }, { type: "blur" }])).toEqual(CLOSED)
    expect(run([{ type: "click" }, { type: "blur" }])).toEqual({ open: true, pinned: true })
    expect(run([{ type: "click" }, { type: "escape" }])).toEqual(CLOSED)
  })
})

describe("infotip placement", () => {
  const term = (left: number, top: number, width = 60) => ({ left, top, bottom: top + 20, width })

  it("fits a 320px phone: narrower than the screen and inside it", () => {
    for (const left of [0, 100, 280]) {
      const p = placeTip(term(left, 200), { width: 320, height: 640 }, 150)
      expect(p.width).toBe(304)
      expect(p.left).toBeGreaterThanOrEqual(8)
      expect(p.left + p.width).toBeLessThanOrEqual(312)
    }
  })

  it("is 320px wide and centred on the term on a desktop", () => {
    const p = placeTip(term(600, 200, 80), { width: 1440, height: 900 }, 150)
    expect(p).toEqual({ top: 228, left: 480, width: 320, above: false })
  })

  it("opens above a term near the bottom of the screen, and below when neither fits", () => {
    expect(placeTip(term(100, 760), { width: 375, height: 812 }, 150).above).toBe(true)
    expect(placeTip(term(100, 100), { width: 375, height: 200 }, 150).above).toBe(false)
  })
})

describe("saved bookmarks and recent entries", () => {
  it("keep only slug-shaped strings, without duplicates, within limits", () => {
    expect(cleanLibrarySaved({ bookmarks: ["lagna", "lagna", 3, "Bad Slug", "<x>"], recent: "nope" })).toEqual({ bookmarks: ["lagna"], recent: [] })
    expect(cleanLibrarySaved(null)).toEqual({ bookmarks: [], recent: [] })
    expect(cleanLibrarySaved({ recent: Array.from({ length: 30 }, (_, i) => `e${i}`) }).recent).toHaveLength(MAX_RECENT)
  })
})

describe("term markup", () => {
  it("renders a known term as a button that controls its tip", () => {
    const html = render(<Term slug="navamsha" />)
    expect(html).toMatch(/^<button type="button" data-term="navamsha" aria-expanded="false"/)
    expect(html).toContain(">Navamsha</button>")
  })

  it("renders an unknown slug as plain text, so a stale link can't break a page", () => {
    expect(render(<Term slug="no-such-term">label</Term>)).toBe("<span>label</span>")
  })

  it("outside the library pages renders the button at once and loads the entry on first use", () => {
    expect(renderToStaticMarkup(<Term slug="lagna">Lagna</Term>)).toMatch(/^<button type="button" data-term="lagna"[^>]*>Lagna<\/button>$/)
  })

  it("turns [[links]] into terms and paragraphs into <p>, without linking an entry to itself", () => {
    const html = render(<RichText text={"The [[lagna]] and [[navamsha|D9]].\n\nSecond, the Moon."} self="navamsha" />)
    expect(html).toMatch(/^<p>The <button type="button" data-term="lagna"[^>]*>Lagna<\/button> and D9\.<\/p><p>Second, the <button type="button" data-term="chandra"[^>]*>Moon<\/button>\.<\/p>$/)
  })

  it("renders a full entry with every section, its sources and clickable related terms", () => {
    const entry = LIBRARY.bySlug.get("vimshottari-dasha")!
    const html = render(<EntryArticle entry={entry} preview />)
    for (const heading of ["Meaning", "Sanskrit origin", "Derivation and calculation", "Example", "Traditions and interpretations", "Related terms", "Sources"]) expect(html).toContain(`>${heading}</h2>`)
    expect(html).toContain('data-term="mahadasha"')
    expect(html).toContain("Brihat Parashara Hora Shastra")
    expect(html).toContain("Ch. 46, verses 2–5")
    expect(html).not.toContain("locator not yet checked")
    // A chapter nobody has compared with the edition says so.
    expect(render(<EntryArticle entry={LIBRARY.bySlug.get("graha-yuddha")!} preview />)).toContain("locator not yet checked")
  })

  it("shows rules and the views of different schools", () => {
    const html = render(<EntryArticle entry={LIBRARY.bySlug.get("gajakesari-yoga")!} preview />)
    for (const heading of ["Rules and conditions", "How the schools differ"]) expect(html).toContain(`>${heading}</h2>`)
  })

  it("shows the caution box for disputed entries", () => {
    const html = render(<EntryArticle entry={LIBRARY.bySlug.get("kaal-sarp-dosha")!} preview />)
    expect(html).toContain("Uncertain or disputed")
    expect(html).toContain("Disputed or uncertain")
  })
})
