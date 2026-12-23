import { Fragment, type CSSProperties, type ReactNode } from "react"
import Link from "next/link"
import { cleanDoc, outline, type Doc, type Mark, type Node } from "@/lib/blogs/doc"
import { pictureSrc, type Pictures, type Size } from "@/lib/blogs/types"
import { cn } from "@/lib/utils"

/** A stored picture in the sizes it was saved in. `sizes` says how wide it is shown. */
export function Img({ id, size, alt, sizes, eager, className }: { id: string; size: Size; alt: string; sizes: string; eager?: boolean; className?: string }) {
  return (
    // The sizes are made at upload, so Next.js has nothing left to optimise.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={pictureSrc(id, size.widths.find((w) => w >= 1280) ?? size.widths.at(-1)!, size.ai)}
      srcSet={size.widths.map((w) => `${pictureSrc(id, w, size.ai)} ${w}w`).join(", ")}
      sizes={sizes} width={size.width} height={size.height} alt={alt} className={className}
      {...(eager ? { fetchPriority: "high" as const } : { loading: "lazy" as const, decoding: "async" as const })}
    />
  )
}

const marked = (text: ReactNode, marks: Mark[] = []): ReactNode =>
  marks.reduceRight<ReactNode>((inner, m) => {
    switch (m.type) {
      case "bold": return <strong>{inner}</strong>
      case "italic": return <em>{inner}</em>
      case "underline": return <u>{inner}</u>
      case "strike": return <s>{inner}</s>
      case "code": return <code>{inner}</code>
      case "link": return /^[/#]/.test(m.attrs.href) ? <Link href={m.attrs.href} prefetch={false}>{inner}</Link> : <a href={m.attrs.href} rel="nofollow ugc noopener">{inner}</a>
    }
  }, text)

export const ARTICLE = "blog-text"
const FRAME = { small: "mx-auto max-w-sm", normal: "", wide: "lg:-mx-24" } as const

/** A document as React elements. There is no HTML anywhere on the way, so nothing in a text can become markup or script. */
export function ArticleBody({ doc: input, pictures, className }: { doc: Doc; pictures: Pictures; className?: string }) {
  const doc = cleanDoc(input)
  const headings = outline(doc)[Symbol.iterator]()
  const render = (n: Node, key: number, top = false): ReactNode => {
    const inside = n.content?.map((c, i) => render(c, i)) ?? null
    const style: CSSProperties | undefined = n.attrs?.textAlign ? { textAlign: n.attrs.textAlign as CSSProperties["textAlign"] } : undefined
    switch (n.type) {
      case "text": return <Fragment key={key}>{marked(n.text, n.marks)}</Fragment>
      case "hardBreak": return <br key={key} />
      case "paragraph": return <p key={key} style={style}>{inside}</p>
      case "heading": {
        // The title of the page is its only first-level heading.
        const level = n.attrs!.level as number
        const Tag = `h${level + 1}` as "h2"
        const id = top && n.content?.some((c) => c.text?.trim()) ? headings.next().value?.id : undefined
        return <Tag key={key} id={id} data-level={level} style={style}>{inside}</Tag>
      }
      case "bulletList": return <ul key={key}>{inside}</ul>
      case "orderedList": return <ol key={key} start={n.attrs!.start === 1 ? undefined : (n.attrs!.start as number)}>{inside}</ol>
      case "listItem": return <li key={key}>{inside}</li>
      case "blockquote": return <blockquote key={key}>{inside}</blockquote>
      case "codeBlock": return <pre key={key} tabIndex={0}><code>{inside}</code></pre>
      case "horizontalRule": return <hr key={key} />
      case "table": return <div key={key} className="blog-table" tabIndex={0}><table><tbody>{inside}</tbody></table></div>
      case "tableRow": return <tr key={key}>{inside}</tr>
      case "tableHeader":
      case "tableCell": {
        const Cell = n.type === "tableHeader" ? "th" : "td"
        const { colspan, rowspan } = n.attrs as { colspan: number; rowspan: number }
        return <Cell key={key} colSpan={colspan > 1 ? colspan : undefined} rowSpan={rowspan > 1 ? rowspan : undefined}>{inside}</Cell>
      }
      case "image": {
        const { asset, alt, caption, width } = n.attrs as { asset: string; alt: string; caption: string; width: keyof typeof FRAME }
        const size = pictures[asset]
        return size ? (
          <figure key={key} className={FRAME[width]}>
            <Img id={asset} size={size} alt={alt} sizes={width === "small" ? "24rem" : width === "wide" ? "(min-width: 1024px) 60rem, 100vw" : "(min-width: 768px) 44rem, 100vw"} />
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        ) : null
      }
    }
    return null
  }
  return <div className={cn(ARTICLE, className)}>{doc.content.map((n, i) => render(n, i, true))}</div>
}
