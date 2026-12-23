import { ArticleBody, Img } from "@/components/blogs/article-body"
import type { Shown } from "@/components/blogs/article-view"
import { DESKS } from "@/lib/blogs/desks"
import type { Card } from "@/lib/blogs/types"
import { T } from "@/lib/i18n"
import type { AIBlogCardProps } from "./AIBlogCard"
import AIBlogLayout from "./AIBlogPage/aibloglayout"

/** The same day for every reader, so the server and the browser never disagree. */
const day = (iso: string, month: "short" | "long" = "short") => new Intl.DateTimeFormat("en-GB", { day: "numeric", month, year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso))

/** A published article as a card of the AI Blogs page. */
export const cardOf = (a: Card): AIBlogCardProps => ({ id: a.id, title: a.title, image: "", imageAlt: a.cover?.alt || a.title, cover: a.cover, href: DESKS.ai.article(a.slug), category: a.category?.name, date: day(a.publishedAt), iso: a.publishedAt.slice(0, 10) })

/** A published article in the design of the AI Blogs article page. The editor's preview shows the same. */
export function AiArticle({ article: a, preview }: { article: Shown; preview?: boolean }) {
  return (
    <AIBlogLayout
      preview={preview}
      post={{ title: a.title, subtitle: a.subtitle, date: a.publishedAt ? day(a.publishedAt, "long") : "", author: a.author.name, readingTime: `${a.readingTime} min read` }}
      hero={a.cover && <Img id={a.cover.id} size={a.cover} alt={a.cover.alt} eager sizes="(min-width: 1024px) 48rem, 100vw" className="absolute inset-0 h-full w-full object-cover" />}
    >
      <ArticleBody doc={a.content} pictures={a.pictures} className="ai-text" />
      {a.references.length > 0 && (
        <section aria-labelledby="references" className="mt-14 border-t border-black/10 pt-8">
          <h2 id="references" className="scroll-mt-24 text-2xl font-medium tracking-tight"><T>References</T></h2>
          <ol className="mt-4 list-decimal space-y-3 pl-6 text-[#1d1d1f]">
            {a.references.map((r, i) => <li key={i} className="break-words">{r.text}{r.url && <> <a href={r.url} rel="nofollow noopener" className="text-sky-700 underline underline-offset-4">{r.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a></>}</li>)}
          </ol>
        </section>
      )}
    </AIBlogLayout>
  )
}
