/**
 * Makes text copied from Word, Google Docs and web pages usable before the editor reads it. The editor itself keeps only the
 * parts it knows; this restores what those programs hide in their own ways: Word's lists are paragraphs with a painted bullet,
 * and Google Docs wraps everything in a bold tag that isn't bold.
 */
const LIST = /mso-list:\s*l\d+\s+level(\d+)/i
const NUMBER = /^\s*\(?([0-9]{1,3}|[a-z]|[ivxlc]{1,6})[.)]/i

export function preparePaste(html: string): { html: string; pictures: number } {
  const doc = new DOMParser().parseFromString(html, "text/html")
  const root = doc.body
  root.querySelectorAll("script, style, meta, link, title, xml, iframe, object, embed, form, input, button, svg, template").forEach((n) => n.remove())
  // Pictures from other places can't be taken over; those of this article keep their number.
  const foreign = [...root.querySelectorAll("img:not([data-asset]), picture, video, audio")]
  foreign.forEach((n) => n.remove())
  root.querySelectorAll('b[id^="docs-internal-guid"], b[style*="font-weight:normal"], b[style*="font-weight: normal"]').forEach((n) => n.replaceWith(...n.childNodes))
  root.querySelectorAll("p.MsoTitle").forEach((n) => rename(doc, n, "h1"))
  root.querySelectorAll("h5, h6").forEach((n) => rename(doc, n, "h4"))
  wordLists(doc, root)
  // Word's empty line is a paragraph with a hard space.
  root.querySelectorAll("p").forEach((n) => /^[\s\u00a0]*$/.test(n.textContent ?? "") && !n.querySelector("img, br") && !n.closest("td, th, li") && n.remove())
  // Comments last: Word puts conditions in them.
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_COMMENT)
  const comments: Node[] = []
  while (walker.nextNode()) comments.push(walker.currentNode)
  comments.forEach((c) => (c as Comment).remove())
  return { html: root.innerHTML, pictures: foreign.length }
}

function rename(doc: Document, from: Element, tag: string) {
  const to = doc.createElement(tag)
  to.append(...from.childNodes)
  from.replaceWith(to)
}

function wordLists(doc: Document, root: HTMLElement) {
  const isItem = (n: Element | null): n is HTMLElement => !!n && n.tagName === "P" && LIST.test(n.getAttribute("style") ?? "")
  for (const first of [...root.querySelectorAll<HTMLElement>("p[style*='mso-list']")]) {
    if (!first.isConnected || !isItem(first) || isItem(first.previousElementSibling)) continue
    const items: HTMLElement[] = []
    for (let n: Element | null = first; isItem(n); n = n.nextElementSibling) items.push(n)
    /** The open lists, outermost first. */
    const open: { level: number; list: HTMLElement }[] = []
    for (const item of items) {
      const level = Number(LIST.exec(item.getAttribute("style") ?? "")![1])
      const bullet = [...item.querySelectorAll<HTMLElement>("span")].find((s) => /mso-list:\s*ignore/i.test(s.getAttribute("style") ?? ""))
      const tag = NUMBER.test(bullet?.textContent ?? "") ? "ol" : "ul"
      bullet?.remove()
      while (open.length && open.at(-1)!.level > level) open.pop()
      if (!open.length || open.at(-1)!.level < level) {
        const list = doc.createElement(tag)
        const parent = open.at(-1)?.list
        if (parent?.lastElementChild) parent.lastElementChild.append(list)
        else first.before(list)
        open.push({ level, list })
      }
      const li = doc.createElement("li"), p = doc.createElement("p")
      p.append(...item.childNodes)
      li.append(p)
      open.at(-1)!.list.append(li)
    }
    items.forEach((i) => i.remove())
  }
}
