import { Extension, type Editor } from "@tiptap/core"
import { Plugin, PluginKey } from "@tiptap/pm/state"
import type { Node } from "@tiptap/pm/model"
import { Decoration, DecorationSet } from "@tiptap/pm/view"

export type FindState = { query: string; matchCase: boolean; at: number; hits: { from: number; to: number }[] }
const EMPTY: FindState = { query: "", matchCase: false, at: 0, hits: [] }
export const findKey = new PluginKey<FindState>("find")

/** Where the words stand. They may run across bold or linked parts, but not from one paragraph into the next. */
export function search(doc: Node, query: string, matchCase: boolean): FindState["hits"] {
  const hits: FindState["hits"] = []
  const fold = (s: string) => (matchCase ? s : [...s].map((c) => (c.toLowerCase().length === c.length ? c.toLowerCase() : c)).join(""))
  const wanted = fold(query)
  if (!wanted) return hits
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const text = fold(node.textBetween(0, node.content.size, undefined, "\ufffc"))
    for (let i = text.indexOf(wanted); i >= 0 && hits.length < 2000; i = text.indexOf(wanted, i + wanted.length)) hits.push({ from: pos + 1 + i, to: pos + 1 + i + wanted.length })
    return false
  })
  return hits
}

export const Find = Extension.create({
  name: "find",
  addProseMirrorPlugins: () => [
    new Plugin<FindState>({
      key: findKey,
      state: {
        init: () => EMPTY,
        apply(tr, old) {
          const change = tr.getMeta(findKey) as Partial<FindState> | undefined
          if (!change && !(tr.docChanged && old.query)) return old
          const next = { ...old, ...change }
          const hits = search(tr.doc, next.query, next.matchCase)
          return { ...next, hits, at: hits.length ? ((next.at % hits.length) + hits.length) % hits.length : 0 }
        },
      },
      props: {
        decorations(state) {
          const { hits, at } = findKey.getState(state)!
          return hits.length ? DecorationSet.create(state.doc, hits.map((h, i) => Decoration.inline(h.from, h.to, { class: i === at ? "blog-hit blog-hit-now" : "blog-hit" }))) : null
        },
      },
    }),
  ],
})

export const setFind = (editor: Editor, change: Partial<FindState>) => {
  editor.view.dispatch(editor.state.tr.setMeta(findKey, change).setMeta("addToHistory", false))
  editor.view.dom.querySelector(".blog-hit-now")?.scrollIntoView({ block: "center" })
}
/** Replace the current place, or every place in one step that one "undo" takes back. */
export function replaceHits(editor: Editor, text: string, all: boolean): number {
  const { hits, at } = findKey.getState(editor.state)!
  const chosen = all ? hits : hits.slice(at, at + 1)
  const tr = editor.state.tr
  for (const h of [...chosen].reverse()) {
    if (text) tr.insertText(text, h.from, h.to)
    else tr.delete(h.from, h.to)
  }
  if (chosen.length) editor.view.dispatch(tr)
  return chosen.length
}
