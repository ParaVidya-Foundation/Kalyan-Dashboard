import { mergeAttributes, Node } from "@tiptap/core"
import { TableKit } from "@tiptap/extension-table"
import TextAlign from "@tiptap/extension-text-align"
import { Placeholder } from "@tiptap/extensions"
import { ReactNodeViewRenderer } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { safeHref } from "@/lib/blogs/doc"
import { pictureSrc, type Size } from "@/lib/blogs/types"
import { Find } from "./find"
import { PictureView } from "./picture-view"

export type SizeOf = (id: string) => Size | undefined

/** A picture is a number of our own storage, never an address, so a text can't make its readers load anything from elsewhere. */
export const PictureNode = Node.create<{ sizeOf: SizeOf }>({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addOptions: () => ({ sizeOf: () => undefined }),
  addAttributes() {
    const kept = (name: string, fallback: string) => ({ default: fallback, parseHTML: (el: HTMLElement) => el.getAttribute(`data-${name}`) ?? fallback, renderHTML: (a: Record<string, unknown>) => ({ [`data-${name}`]: a[name] }) })
    return { asset: kept("asset", ""), alt: kept("alt", ""), caption: kept("caption", ""), width: kept("width", "normal") }
  },
  // A picture copied from another article stays there: it belongs to that article.
  parseHTML() {
    return [{ tag: "figure[data-asset]", getAttrs: (el) => (this.options.sizeOf(el.getAttribute("data-asset")!) ? null : false) }]
  },
  renderHTML({ HTMLAttributes, node }) {
    return ["figure", mergeAttributes(HTMLAttributes), ["img", { "data-asset": node.attrs.asset, src: pictureSrc(node.attrs.asset, this.options.sizeOf(node.attrs.asset)?.widths[0] ?? 640, this.options.sizeOf(node.attrs.asset)?.ai), alt: node.attrs.alt }]]
  },
  addNodeView: () => ReactNodeViewRenderer(PictureView),
})

export const extensions = (sizeOf: SizeOf) => [
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4] },
    link: { openOnClick: false, autolink: true, defaultProtocol: "https", isAllowedUri: (url) => !!safeHref(/^(https?:|mailto:|[/#])/i.test(url) ? url : `https://${url}`), HTMLAttributes: { target: null, rel: null } },
  }),
  TextAlign.configure({ types: ["heading", "paragraph"], alignments: ["left", "center", "right", "justify"] }),
  TableKit.configure({ table: { resizable: false } }),
  Placeholder.configure({ placeholder: "Write your article…" }),
  PictureNode.configure({ sizeOf }),
  Find,
]
