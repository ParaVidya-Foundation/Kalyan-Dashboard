import Link from "next/link"
import { Face } from "@/components/connect/kit"
import { ArrowRight } from "lucide-react"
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

/** A card of the blog's front page: a large picture with the category and the date on it. */
export function ListingCard({ article: a, eager }: { article: Card; eager?: boolean }) {
  const badge = "rounded-full px-3 py-1 text-xs font-medium shadow-sm"
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-gradient-to-b from-white to-gray-50 shadow-md transition duration-300 hover:border-sky-200 hover:shadow-xl motion-safe:hover:-translate-y-1">
      <div className="relative aspect-[4/3] overflow-hidden bg-amber-50">
        {a.cover ? <Img id={a.cover.id} size={a.cover} alt="" eager={eager} sizes="(min-width: 1024px) 26rem, (min-width: 640px) 50vw, 100vw" className="size-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-105" /> : <div aria-hidden className="grid size-full place-items-center font-playfair text-8xl text-amber-800/60">{a.title.charAt(0)}</div>}
        <div className="absolute inset-x-3 top-3 flex flex-wrap items-start gap-2">
          {a.category && <span className={cn(badge, "bg-white text-gray-700")}><T>{a.category.name}</T></span>}
          {a.featured && <span className={cn(badge, "bg-amber-100 text-amber-950")}><T>Featured</T></span>}
          <span className={cn(badge, "ml-auto bg-sky-700 text-white")}><When at={a.publishedAt} /></span>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <h3 className="line-clamp-3 break-words text-lg font-semibold text-gray-900 transition-colors group-hover:text-sky-700 sm:text-xl"><Link href={articleHref(a.slug)} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-sky-700">{a.title}</Link></h3>
        <p className="mt-2 text-sm italic text-gray-600"><T>By</T> {a.author.slug ? <Link href={personHref(a.author.slug)} className="relative z-10 underline-offset-4 hover:underline">{a.author.name}</Link> : a.author.name}</p>
        <p className="mb-5 mt-3 line-clamp-3 text-sm leading-relaxed text-gray-600">{a.excerpt}</p>
        <div className="mt-auto flex items-center justify-between gap-3">
          {/* The title's link covers the whole card, so this is only its look. */}
          <span aria-hidden className="inline-flex items-center gap-2 rounded-full bg-sky-700 px-4 py-2 text-sm font-medium text-white transition-colors group-hover:bg-sky-800"><T>Read More</T><ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-1" /></span>
          <span className="text-xs text-gray-600"><Minutes n={a.readingTime} /></span>
        </div>
      </div>
    </article>
  )
}
