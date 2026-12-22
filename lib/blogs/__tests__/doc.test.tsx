import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { ArticleBody } from "@/components/blogs/article-body"
import { cleanDoc, countWords, outline, picturesIn, safeHref, textOf, type Doc } from "../doc"

vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }))
const text = (t: string, ...marks: object[]) => ({ type: "text", text: t, marks })
const par = (...content: object[]) => ({ type: "paragraph", content })
const show = (doc: unknown) => renderToStaticMarkup(<ArticleBody doc={doc as Doc} pictures={{ [ID]: { width: 900, height: 600, widths: [640, 900] } }} />)
const ID = "7b1c1d2e-0000-4000-8000-000000000001"

describe("links", () => {
  it("allows web, e-mail, this site and this page only", () => {
    for (const ok of ["https://example.test/a?b=1#c", "http://example.test", "mailto:me@example.test", "/education/library", "#part-2"]) expect(safeHref(ok)).toBe(ok)
    for (const bad of ["javascript:alert(1)", "JaVaScript:alert(1)", " javascript:alert(1)", "java\nscript:alert(1)", "\u0001javascript:alert(1)", "data:text/html,<script>", "vbscript:x", "//evil.test", "/\\evil.test", "\\\\evil.test", "ftp://x", "https:", "", null, {}, "x".repeat(2000)]) expect(safeHref(bad)).toBeNull()
  })
})
describe("cleaning", () => {
  it("drops unknown parts, settings and marks, and keeps the text", () => {
    const doc = cleanDoc({ type: "doc", evil: 1, content: [
      { type: "script", content: [text("alert(1)")] }, { type: "iframe", attrs: { src: "x" } },
      par(text("Good", { type: "bold", attrs: { onclick: "x" } }, { type: "blink" }, { type: "link", attrs: { href: "javascript:1", onclick: "x" } })),
      { type: "heading", attrs: { level: 99, style: "x", textAlign: "center" }, content: [text("Title")] }, { type: "image", attrs: { src: "https://evil.test/x.png" } }, { type: "image", attrs: { asset: ID, alt: "A", onerror: "x", width: "300%" } },
    ] })
    expect(doc).toEqual({ type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Good", marks: [{ type: "bold" }] }] }, { type: "heading", attrs: { level: 2, textAlign: "center" }, content: [{ type: "text", text: "Title" }] },
      { type: "image", attrs: { asset: ID, alt: "A", caption: "", width: "normal" } },
    ] })
    expect(picturesIn(doc)).toEqual([ID])
  })
  it("survives nonsense and endless nesting", () => {
    let deep: object = par(text("x"))
    for (let i = 0; i < 5000; i++) deep = { type: "blockquote", content: [deep] }
    for (const bad of [null, 1, "x", [], {}, { content: "x" }, { content: [null, 1, { type: null }] }, { content: [deep] }]) expect(cleanDoc(bad).type).toBe("doc")
    expect(JSON.stringify(cleanDoc({ content: [deep] })).length).toBeLessThan(2000)
  })
  it("cleans its own result to the same thing", () => {
    const doc = cleanDoc({ content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [par(text("a"))] }, { type: "tableHeader" }] }] }, { type: "orderedList", attrs: { start: 3, type: "a" }, content: [{ type: "listItem", content: [par(text("b"))] }] }] })
    expect(cleanDoc(doc)).toEqual(doc)
  })
})
describe("showing", () => {
  it("writes text as text, whatever it looks like", () => {
    const html = show({ content: [par(text('<img src=x onerror="alert(1)">'), text("<script>alert(1)</script>", { type: "code" })), { type: "codeBlock", content: [text("</code><script>")] }] })
    expect(html).not.toMatch(/<script|<img/)
    expect(html).toContain("&lt;script&gt;")
  })
  it("marks other sites' links, keeps ours plain, and numbers repeated headings", () => {
    const h = (t: string, level = 2) => ({ type: "heading", attrs: { level }, content: [text(t)] })
    const doc = { content: [h("The Moon"), h("The Moon", 1), h("चन्द्र"), par(text("a", { type: "link", attrs: { href: "https://x.test" } }), text("b", { type: "link", attrs: { href: "/people" } }))] }
    expect(outline(cleanDoc(doc)).map((x) => x.id)).toEqual(["the-moon", "the-moon-2", "part"])
    const html = show(doc)
    expect(html).toContain('<h3 id="the-moon"')
    expect(html).toContain('<h2 id="the-moon-2"')
    expect(html).toContain('<a href="https://x.test" rel="nofollow ugc noopener">a</a><a href="/people">b</a>')
  })
  it("shows only pictures it knows, with description and caption", () => {
    const html = show({ content: [{ type: "image", attrs: { asset: ID, alt: "Two charts", caption: "Fig. 1" } }, { type: "image", attrs: { asset: ID.replace("1", "2"), alt: "gone" } }] })
    expect(html).toContain('alt="Two charts"')
    expect(html).toContain("<figcaption>Fig. 1</figcaption>")
    expect(html).not.toContain("gone")
  })
})
it("counts words as the database does", () => {
  expect(countWords("Rahu, the shadow — planet: it's 1 node … नक्षत्र राहु")).toBe(9)
  expect(textOf({ type: "paragraph", content: [{ type: "text", text: "bo" }, { type: "text", text: "ld" }] })).toBe("bold")
})
