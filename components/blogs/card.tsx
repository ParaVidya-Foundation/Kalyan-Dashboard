import Link from "next/link"
import { Face } from "@/components/connect/kit"
import { When } from "@/components/research/library/kit"
import { articleHref, type Card } from "@/lib/blogs/types"
import { T } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { cn } from "@/lib/utils"
import { Img } from "./article-body"
import { Minutes } from "./article-view"

/** The whole card leads to the article; the author's name keeps its own link. */
export function BlogCard({ article: a, wide, eager, level = 3, byline = true }: { article: Card; wide?: boolean; eager?: boolean; level?: 2 | 3; byline?: boolean }) {
  const H = `h${level}` as "h2"
  return (
    <article className={cn("group relative flex h-full flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white", wide && "md:grid md:grid-cols-2")}>
      {a.cover ? (
        <div className={cn("aspect-[16/9] overflow-hidden bg-stone-100", wide && "md:aspect-auto md:min-h-80")}><Img id={a.cover.id} size={a.cover} alt="" eager={eager} sizes={wide ? "(min-width: 768px) 36rem, 100vw" : "(min-width: 1024px) 22rem, (min-width: 640px) 50vw, 100vw"} className="size-full object-cover" /></div>
      ) : (
        wide && <div aria-hidden className="hidden place-items-center bg-amber-50 font-playfair text-8xl text-amber-800/60 md:grid">{a.title.charAt(0)}</div>
      )}
      <div className={cn("flex flex-1 flex-col p-5", wide && "md:justify-center md:p-8")}>
        {a.category && <p className="text-xs font-semibold text-amber-800"><T>{a.category.name}</T></p>}
        <H className={cn("mt-1.5 text-balance break-words font-playfair text-xl font-semibold leading-snug text-stone-900", wide && "md:text-3xl")}><Link href={articleHref(a.slug)} className="underline-offset-4 after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-amber-600 group-hover:underline">{a.title}</Link></H>
        <p className={cn("mt-2 line-clamp-3 text-sm leading-relaxed text-stone-600", wide && "md:text-base")}>{a.excerpt}</p>
        <div className="mt-auto flex items-center gap-2.5 pt-4 text-xs text-stone-600">
          {byline && <Face person={a.author} size="size-8 text-xs" />}
          <p className="min-w-0">
            {byline && <span className="block truncate font-medium text-stone-900">{a.author.slug ? <Link href={personHref(a.author.slug)} className="relative z-10 underline-offset-4 hover:underline">{a.author.name}</Link> : a.author.name}</span>}
            <When at={a.publishedAt} /> · <Minutes n={a.readingTime} />
          </p>
        </div>
      </div>
    </article>
  )
}
export const BlogGrid = ({ items, level, byline }: { items: Card[]; level?: 2 | 3; byline?: boolean }) => <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{items.map((a) => <li key={a.id}><BlogCard article={a} level={level} byline={byline} /></li>)}</ul>
