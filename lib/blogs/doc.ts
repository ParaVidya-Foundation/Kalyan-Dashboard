/**
 * The text of an article: a small, closed document format (the JSON of the editor). Nothing here is HTML.
 * `cleanDoc` rebuilds a document from the parts below and drops everything else, so whatever a browser
 * sends, only known parts, known settings and safe links are stored or shown. The database checks again.
 */
export type Mark = { type: "bold" | "italic" | "underline" | "strike" | "code" } | { type: "link"; attrs: { href: string } }
export type Align = "center" | "right" | "justify"
export type PictureWidth = "small" | "normal" | "wide"
export type Node = {
  type: string
  attrs?: Record<string, unknown>
  content?: Node[]
  marks?: Mark[]
  text?: string
}
export type Doc = { type: "doc"; content: Node[] }
export const EMPTY_DOC: Doc = { type: "doc", content: [] }

const INLINE = ["text", "hardBreak"]
const BLOCK = ["paragraph", "heading", "bulletList", "orderedList", "blockquote", "codeBlock", "horizontalRule", "image", "table"]
/** What each part may hold. */
const CONTENT: Record<string, string[]> = {
  doc: BLOCK, paragraph: INLINE, heading: INLINE, codeBlock: ["text"], bulletList: ["listItem"], orderedList: ["listItem"], listItem: BLOCK, blockquote: BLOCK,
  table: ["tableRow"], tableRow: ["tableCell", "tableHeader"], tableCell: BLOCK, tableHeader: BLOCK,
}
/** Meaningless without something in them; an empty paragraph or cell is fine. */
const NEEDS_CONTENT = new Set(["bulletList", "orderedList", "listItem", "blockquote", "table", "tableRow", "tableCell", "tableHeader"])
const SIMPLE = new Set(["bold", "italic", "underline", "strike", "code"])
const MAX_DEPTH = 16
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The address as it may be used in a link, or null. Web, e-mail, pages of this site and parts of this page. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== "string") return null
  const href = value.trim()
  // Browsers ignore control characters inside an address, so "java\nscript:" would be one.
  if (!href || href.length > 1000 || /[\u0000-\u001f\u007f\\]/.test(href)) return null
  if (/^#[\w-]*$/.test(href) || /^\/(?!\/)/.test(href)) return href
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(href)) return href
  return /^https?:\/\//i.test(href) && URL.canParse(href) ? href : null
}

const whole = (value: unknown, min: number, max: number) => (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max ? value : undefined)
function attrsOf(type: string, a: Record<string, unknown>): Record<string, unknown> | null | undefined {
  const align = ["center", "right", "justify"].includes(a.textAlign as string) ? { textAlign: a.textAlign } : {}
  switch (type) {
    case "paragraph": return align
    case "heading": return { level: whole(a.level, 1, 4) ?? 2, ...align }
    case "orderedList": return { start: whole(a.start, 0, 100_000) ?? 1 }
    case "tableCell":
    case "tableHeader": return { colspan: whole(a.colspan, 1, 50) ?? 1, rowspan: whole(a.rowspan, 1, 200) ?? 1 }
    case "image":
      if (typeof a.asset !== "string" || !UUID.test(a.asset)) return null
      return { asset: a.asset, alt: String(a.alt ?? "").slice(0, 300), caption: String(a.caption ?? "").slice(0, 400), width: a.width === "small" || a.width === "wide" ? a.width : "normal" }
  }
  return undefined
}

function clean(input: unknown, allowed: string[], depth: number): Node[] {
  if (!input || typeof input !== "object" || depth > MAX_DEPTH) return []
  const n = input as Node
  if (!allowed.includes(n.type)) return []
  if (n.type === "text") {
    if (typeof n.text !== "string" || !n.text) return []
    const marks: Mark[] = []
    for (const m of Array.isArray(n.marks) ? n.marks : []) {
      if (!m || marks.some((x) => x.type === m.type)) continue
      if (SIMPLE.has(m.type)) marks.push({ type: m.type } as Mark)
      else if (m.type === "link") {
        const href = safeHref(m.attrs?.href)
        if (href) marks.push({ type: "link", attrs: { href } })
      }
    }
    return [{ type: "text", text: n.text, ...(marks.length && { marks }) }]
  }
  const attrs = attrsOf(n.type, (n.attrs ?? {}) as Record<string, unknown>)
  if (attrs === null) return []
  const inside = CONTENT[n.type]
  const content = inside && Array.isArray(n.content) ? n.content.flatMap((c) => clean(c, inside, depth + 1)) : []
  if (n.type === "codeBlock") for (const c of content) delete c.marks
  if (NEEDS_CONTENT.has(n.type) && !content.length) {
    if (n.type !== "tableCell" && n.type !== "tableHeader" && n.type !== "listItem") return []
    content.push({ type: "paragraph" })
  }
  return [{ type: n.type, ...(attrs && Object.keys(attrs).length && { attrs }), ...(content.length && { content }) }]
}
export function cleanDoc(input: unknown): Doc {
  const [doc] = clean(input && typeof input === "object" ? { ...(input as Node), type: "doc" } : null, ["doc"], 0)
  return { type: "doc", content: doc?.content ?? [] }
}

export const textOf = (n: Node): string => n.text ?? (n.type === "hardBreak" ? " " : (n.content ?? []).map(textOf).join(CONTENT[n.type]?.includes("text") ? "" : " "))
/** The database counts the same way (private.blog_words); this one is for the editor's own display. */
export const countWords = (text: string) => text.match(/[^\s]*[^\s!-/:-@[-`{-~–—…•“”‘’।॥][^\s]*/g)?.length ?? 0

export function picturesIn(doc: Doc): string[] {
  const found = new Set<string>()
  const visit = (n: Node) => (n.type === "image" && found.add(n.attrs!.asset as string), n.content?.forEach(visit))
  doc.content.forEach(visit)
  return [...found]
}

export type Heading = { id: string; level: number; text: string }
/** The table of contents: headings that stand on their own, with an address each. */
export function outline(doc: Doc): Heading[] {
  const used = new Set<string>()
  return doc.content.flatMap((n) => {
    const text = n.type === "heading" ? textOf(n).trim() : ""
    if (!text) return []
    const base = text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "part"
    let id = base
    for (let i = 2; used.has(id); i++) id = `${base}-${i}`
    used.add(id)
    return [{ id, level: n.attrs!.level as number, text }]
  })
}
