"use client"

import { useRef, useState, type ReactNode } from "react"
import { useEditorState, type Editor } from "@tiptap/react"
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Code, CodeSquare, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Quote, Redo2, Replace, Strikethrough, Table2, Underline, Undo2 } from "lucide-react"
import { btn, INPUT } from "@/components/research/library/styles"
import { safeHref } from "@/lib/blogs/doc"
import { cn } from "@/lib/utils"
import { findKey, replaceHits, setFind } from "./find"
import { ACCEPT } from "./upload"

function Tool({ label, keys, on, disabled, onClick, children }: { label: string; keys?: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    // Keep the selection in the text while a button is pressed.
    <button type="button" aria-label={label} title={keys ? `${label} (${keys})` : label} aria-pressed={on} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}
      className={cn("grid size-10 shrink-0 place-items-center rounded-lg text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 disabled:opacity-35 [&_svg]:size-4", on && "bg-amber-100 text-amber-950")}>
      {children}
    </button>
  )
}
const Gap = () => <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-stone-200" />
const ALIGN = [["left", "Left", AlignLeft], ["center", "Centre", AlignCenter], ["right", "Right", AlignRight], ["justify", "Justify", AlignJustify]] as const

export type Panel = "link" | "find" | null

export function Toolbar({ editor, panel, setPanel, onFiles }: { editor: Editor; panel: Panel; setPanel: (p: Panel) => void; onFiles: (files: File[]) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: ([1, 2, 3, 4].find((level) => e.isActive("heading", { level })) ?? 0) as 0 | 1 | 2 | 3 | 4,
      on: Object.fromEntries(["bold", "italic", "underline", "strike", "code", "link", "bulletList", "orderedList", "blockquote", "codeBlock", "table"].map((n) => [n, e.isActive(n)])),
      align: ALIGN.find(([a]) => e.isActive({ textAlign: a }))?.[0] ?? "left", undo: e.can().undo(), redo: e.can().redo(),
    }),
  })
  const go = () => editor.chain().focus()
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+"
  return (
    <div className="border-b border-stone-200 bg-white/95 backdrop-blur">
      <div role="group" aria-label="Formatting" className="mx-auto flex max-w-6xl items-center gap-0.5 overflow-x-auto px-3 py-1.5 sm:flex-wrap sm:px-4">
        <Tool label="Undo" keys={`${mod}Z`} disabled={!s.undo} onClick={() => go().undo().run()}><Undo2 aria-hidden /></Tool>
        <Tool label="Redo" keys={`${mod}Shift+Z`} disabled={!s.redo} onClick={() => go().redo().run()}><Redo2 aria-hidden /></Tool>
        <Gap />
        <select aria-label="Paragraph style" value={s.block} className="h-10 shrink-0 rounded-lg border-0 bg-transparent pl-2 pr-7 text-sm font-medium text-stone-800 hover:bg-stone-100 focus:ring-2 focus:ring-amber-600"
          onChange={(e) => { const level = Number(e.target.value) as 0 | 1 | 2 | 3 | 4; if (level) go().setHeading({ level }).run(); else go().setParagraph().run() }}>
          <option value={0}>Text</option>
          {[1, 2, 3, 4].map((l) => <option key={l} value={l}>Heading {l}</option>)}
        </select>
        <Gap />
        <Tool label="Bold" keys={`${mod}B`} on={s.on.bold} onClick={() => go().toggleBold().run()}><Bold aria-hidden /></Tool>
        <Tool label="Italic" keys={`${mod}I`} on={s.on.italic} onClick={() => go().toggleItalic().run()}><Italic aria-hidden /></Tool>
        <Tool label="Underline" keys={`${mod}U`} on={s.on.underline} onClick={() => go().toggleUnderline().run()}><Underline aria-hidden /></Tool>
        <Tool label="Strikethrough" keys={`${mod}Shift+S`} on={s.on.strike} onClick={() => go().toggleStrike().run()}><Strikethrough aria-hidden /></Tool>
        <Tool label="Code" keys={`${mod}E`} on={s.on.code} onClick={() => go().toggleCode().run()}><Code aria-hidden /></Tool>
        <Tool label="Link" keys={`${mod}K`} on={s.on.link || panel === "link"} onClick={() => setPanel(panel === "link" ? null : "link")}><Link2 aria-hidden /></Tool>
        <Gap />
        {ALIGN.map(([a, label, Icon]) => <Tool key={a} label={label} on={s.align === a} onClick={() => go().setTextAlign(a).run()}><Icon aria-hidden /></Tool>)}
        <Gap />
        <Tool label="Bulleted list" keys={`${mod}Shift+8`} on={s.on.bulletList} onClick={() => go().toggleBulletList().run()}><List aria-hidden /></Tool>
        <Tool label="Numbered list" keys={`${mod}Shift+7`} on={s.on.orderedList} onClick={() => go().toggleOrderedList().run()}><ListOrdered aria-hidden /></Tool>
        <Tool label="Quote" keys={`${mod}Shift+B`} on={s.on.blockquote} onClick={() => go().toggleBlockquote().run()}><Quote aria-hidden /></Tool>
        <Tool label="Code block" keys={`${mod}Alt+C`} on={s.on.codeBlock} onClick={() => go().toggleCodeBlock().run()}><CodeSquare aria-hidden /></Tool>
        <Gap />
        <Tool label="Picture" onClick={() => file.current?.click()}><ImagePlus aria-hidden /></Tool>
        <Tool label="Table" on={s.on.table} disabled={s.on.table} onClick={() => go().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 aria-hidden /></Tool>
        <Tool label="Divider" onClick={() => go().setHorizontalRule().run()}><Minus aria-hidden /></Tool>
        <Tool label="Find and replace" keys={`${mod}H`} on={panel === "find"} onClick={() => setPanel(panel === "find" ? null : "find")}><Replace aria-hidden /></Tool>
        <input ref={file} type="file" accept={ACCEPT} multiple hidden aria-label="Choose pictures" onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = "" }} />
      </div>
      {s.on.table && (
        <div role="group" aria-label="Table" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto border-t border-stone-100 px-3 py-1 sm:px-4">
          {([["Row above", () => go().addRowBefore().run()], ["Row below", () => go().addRowAfter().run()], ["Delete row", () => go().deleteRow().run()], ["Column before", () => go().addColumnBefore().run()], ["Column after", () => go().addColumnAfter().run()], ["Delete column", () => go().deleteColumn().run()],
            ["Merge or split cells", () => go().mergeOrSplit().run()], ["Heading row", () => go().toggleHeaderRow().run()], ["Delete table", () => go().deleteTable().run()]] as const).map(([label, act]) => (
            <button key={label} type="button" onMouseDown={(e) => e.preventDefault()} onClick={act} className="min-h-9 shrink-0 whitespace-nowrap rounded-full px-3 text-xs font-medium text-stone-700 hover:bg-stone-100">{label}</button>
          ))}
        </div>
      )}
      {panel === "link" && <LinkPanel editor={editor} close={() => setPanel(null)} />}
      {panel === "find" && <FindPanel editor={editor} close={() => setPanel(null)} />}
    </div>
  )
}

const BAR = "mx-auto flex max-w-6xl flex-wrap items-center gap-2 border-t border-stone-100 px-3 py-2 sm:px-4"
const SMALL = "min-h-10 px-4 text-xs"

function LinkPanel({ editor, close }: { editor: Editor; close: () => void }) {
  const old = (editor.getAttributes("link").href as string) ?? ""
  const [href, setHref] = useState(old)
  const [error, setError] = useState(false)
  const apply = () => {
    const typed = href.trim()
    const good = safeHref(/^(https?:|mailto:|[/#])/i.test(typed) ? typed : /^[^\s@]+@[^\s@]+\.\w+$/.test(typed) ? `mailto:${typed}` : /^[\w-]+(\.[\w-]+)+/.test(typed) ? `https://${typed}` : "")
    if (!good) return setError(true)
    const chain = editor.chain().focus().extendMarkRange("link")
    if (editor.state.selection.empty && !old) chain.insertContent({ type: "text", text: good.replace(/^mailto:/, ""), marks: [{ type: "link", attrs: { href: good } }] }).run()
    else chain.setLink({ href: good }).run()
    close()
  }
  return (
    <form className={BAR} onSubmit={(e) => (e.preventDefault(), apply())} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), close(), editor.commands.focus())}>
      <input autoFocus value={href} onChange={(e) => (setHref(e.target.value), setError(false))} aria-label="Web address" aria-invalid={error} placeholder="https://… or a page of this site, such as /education/library" className={cn(INPUT, "min-w-0 flex-1 basis-64")} />
      <button className={btn("primary", SMALL)}>Set link</button>
      {old && <button type="button" className={btn("plain", SMALL)} onClick={() => (editor.chain().focus().extendMarkRange("link").unsetLink().run(), close())}>Remove link</button>}
      {error && <p role="alert" className="w-full text-sm text-red-800">Please enter a web address, an e-mail address or a page of this site.</p>}
    </form>
  )
}

function FindPanel({ editor, close }: { editor: Editor; close: () => void }) {
  const found = useEditorState({ editor, selector: ({ editor: e }) => findKey.getState(e.state)! })
  const [text, setText] = useState("")
  const [told, setTold] = useState("")
  const end = () => (setFind(editor, { query: "", at: 0 }), close(), editor.commands.focus())
  const step = (by: number) => setFind(editor, { at: found.at + by })
  return (
    <div className={BAR} role="search" aria-label="Find and replace" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); end() } }}>
      <input autoFocus value={found.query} aria-label="Find" placeholder="Find" className={cn(INPUT, "w-40 flex-1")} onChange={(e) => (setTold(""), setFind(editor, { query: e.target.value, at: 0 }))} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), step(e.shiftKey ? -1 : 1))} />
      <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Replace with" placeholder="Replace with" className={cn(INPUT, "w-40 flex-1")} />
      <span role="status" className="min-w-20 text-xs text-stone-600">{told || (found.query ? (found.hits.length ? `${found.at + 1} of ${found.hits.length}` : "Not found") : "")}</span>
      <label className="flex items-center gap-1.5 text-xs text-stone-700"><input type="checkbox" className="size-4 accent-amber-700" checked={found.matchCase} onChange={(e) => setFind(editor, { matchCase: e.target.checked, at: 0 })} />Match case</label>
      <button type="button" className={btn("plain", SMALL)} disabled={!found.hits.length} onClick={() => step(-1)}>Previous</button>
      <button type="button" className={btn("plain", SMALL)} disabled={!found.hits.length} onClick={() => step(1)}>Next</button>
      <button type="button" className={btn("plain", SMALL)} disabled={!found.hits.length} onClick={() => replaceHits(editor, text, false)}>Replace</button>
      <button type="button" className={btn("plain", SMALL)} disabled={!found.hits.length} onClick={() => setTold(`${replaceHits(editor, text, true)} replaced`)}>Replace all</button>
      <button type="button" className={btn("plain", SMALL)} onClick={end}>Close</button>
    </div>
  )
}
