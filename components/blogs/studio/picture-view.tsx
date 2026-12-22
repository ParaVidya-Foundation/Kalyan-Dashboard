"use client"

import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react"
import { GripVertical, Trash2 } from "lucide-react"
import type { PictureWidth } from "@/lib/blogs/doc"
import { cn } from "@/lib/utils"
import { Img } from "../article-body"
import type { SizeOf } from "./extensions"

const WIDTHS: [PictureWidth, string][] = [["small", "Small"], ["normal", "Text width"], ["wide", "Wide"]]
const LINE = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-500 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/25"

/** A picture in the editor: how wide it is, what it shows (read aloud to blind readers) and the line below it. */
export function PictureView({ node, updateAttributes, deleteNode, selected, extension, editor }: NodeViewProps) {
  const { asset, alt, caption, width } = node.attrs as { asset: string; alt: string; caption: string; width: PictureWidth }
  const size = (extension.options as { sizeOf: SizeOf }).sizeOf(asset)
  const still = !editor.isEditable
  return (
    <NodeViewWrapper as="figure" className={cn("group relative", width === "small" && "mx-auto max-w-sm", width === "wide" && "xl:-mx-24")}>
      {size ? <Img id={asset} size={size} alt={alt} sizes="(min-width: 768px) 44rem, 100vw" className="block" /> : <p className="rounded-xl bg-stone-100 p-6 text-center text-sm text-stone-600">This picture is missing.</p>}
      {!still && (
        // The fields are the browser's; the editor must not read their keys as its own.
        <div contentEditable={false} className={cn("mt-2 space-y-2 font-inter", !selected && !alt && "rounded-xl ring-2 ring-amber-300 ring-offset-4")}>
          <div className="flex flex-wrap items-center gap-1">
            <span data-drag-handle className="grid size-9 cursor-grab place-items-center text-stone-500" title="Drag to move"><GripVertical className="size-4" aria-hidden /></span>
            <span role="group" aria-label="Picture width" className="flex gap-1">
              {WIDTHS.map(([w, label]) => <button key={w} type="button" aria-pressed={w === width} onClick={() => updateAttributes({ width: w })} className={cn("min-h-9 rounded-full px-3 text-xs font-medium", w === width ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100")}>{label}</button>)}
            </span>
            <button type="button" onClick={deleteNode} className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-red-800 hover:bg-red-50"><Trash2 className="size-4" aria-hidden />Remove picture</button>
          </div>
          <input className={LINE} value={alt} maxLength={300} aria-label="Description for people who can't see the picture" placeholder="Describe the picture for people who can't see it" onChange={(e) => updateAttributes({ alt: e.target.value })} />
          <input className={LINE} value={caption} maxLength={400} aria-label="Caption" placeholder="Caption (optional), shown below the picture" onChange={(e) => updateAttributes({ caption: e.target.value })} />
        </div>
      )}
    </NodeViewWrapper>
  )
}
