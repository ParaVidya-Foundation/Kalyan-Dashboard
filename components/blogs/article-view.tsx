import type { ReactNode } from "react"
import Link from "next/link"
import { Face } from "@/components/connect/kit"
import { Pill, When } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import type { Doc } from "@/lib/blogs/doc"
import type { Byline, Picture, Pictures, Reference, Term } from "@/lib/blogs/types"
import { T } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { ArticleBody, Img } from "./article-body"

export const Minutes = ({ n }: { n: number }) => <T v={{ n }}>{"{n} min read"}</T>

export type Shown = {
  title: string; subtitle: string; cover: Picture | null; category: Term | null; author: Byline; publishedAt: string | null; updatedAt: string | null; readingTime: number
  content: Doc; pictures: Pictures; references: Reference[]
}
/** An article as readers see it: the page itself, the writer's preview and the editors' review all show this. */
export function ArticleView({ article: a, actions, contents, after }: { article: Shown; actions?: ReactNode; contents?: ReactNode; after?: ReactNode }) {
  return (
    <article className="min-w-0">
      <header className="space-y-5">
        {a.category && <Link href={`/blogs?category=${a.category.slug}`}><Pill tone="bg-amber-50 text-amber-900 ring-amber-200"><T>{a.category.name}</T></Pill></Link>}
        <h1 className="text-balance break-words font-playfair text-4xl font-semibold leading-tight tracking-tight text-stone-900 sm:text-5xl sm:leading-[1.1]">{a.title}</h1>
        {a.subtitle && <p className="text-pretty text-xl leading-relaxed text-stone-600">{a.subtitle}</p>}
        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-stone-200 py-4">
          <div className="flex items-center gap-3">
            <Face person={a.author} size="size-12 text-base" />
            <div className="text-sm">
              <p className="font-semibold text-stone-900">{a.author.slug ? <Link href={personHref(a.author.slug)} rel="author" className="underline-offset-4 hover:underline">{a.author.name}</Link> : a.author.name}</p>
              <p className="mt-0.5 flex flex-wrap gap-x-2 text-stone-600">
                {a.publishedAt && <><When at={a.publishedAt} /><span aria-hidden>·</span></>}
                <Minutes n={a.readingTime} />
                {a.updatedAt && a.publishedAt && Date.parse(a.updatedAt) - Date.parse(a.publishedAt) > 86_400_000 && <><span aria-hidden>·</span><span><T>Updated</T> <When at={a.updatedAt} /></span></>}
              </p>
            </div>
          </div>
          {actions}
        </div>
        {contents}
      </header>
      {a.cover && <Img id={a.cover.id} size={a.cover} alt={a.cover.alt} eager sizes="(min-width: 768px) 44rem, 100vw" className="mt-8 h-auto w-full rounded-2xl" />}
      <ArticleBody doc={a.content} pictures={a.pictures} className="mt-10" />
      {a.references.length > 0 && (
        <section aria-labelledby="references" className="mt-14 border-t border-stone-200 pt-8">
          <h2 id="references" className="scroll-mt-24 font-playfair text-2xl font-semibold text-stone-900"><T>References</T></h2>
          <ol className="mt-4 list-decimal space-y-3 pl-6 text-stone-800 marker:text-stone-500">
            {a.references.map((r, i) => <li key={i} className="break-words">{r.text}{r.url && <> <a href={r.url} rel="nofollow ugc noopener" className={LINK}>{r.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</a></>}</li>)}
          </ol>
        </section>
      )}
      {after}
    </article>
  )
}
