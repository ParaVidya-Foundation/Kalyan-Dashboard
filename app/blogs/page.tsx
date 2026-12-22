import type { Metadata } from "next"
import Link from "next/link"
import { PenLine } from "lucide-react"
import { ListingCard } from "@/components/blogs/card"
import { BlogSearch } from "@/components/blogs/search"
import BlogHero from "@/components/research/blogs/BlogHero"
import { Empty, Unavailable } from "@/components/research/library/kit"
import { Pager } from "@/components/research/library/search"
import { btn, LINK, MAIN } from "@/components/research/library/styles"
import { blogsHref, readFilters } from "@/lib/blogs/query"
import { T } from "@/lib/i18n"
import { pageMetadata } from "@/lib/seo"
import { blogFacets, listArticles } from "@/lib/server/blog/read"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
const SIZE = 12
const DESCRIPTION = "Articles on Vedic astrology, its sources and its practice, written by named authors and read by editors."

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const f = readFilters(await searchParams)
  const facets = f.category || f.tag ? await blogFacets().catch(() => null) : null
  const category = facets?.categories.find((c) => c.slug === f.category)
  const plain = pageMetadata({ title: category ? `${category.name}: articles` : "Blogs", description: category?.description || DESCRIPTION, path: blogsHref({ category: category?.slug }, { page: f.page }), image: "education" })
  // Search results and mixed filters lead people on, but search engines shouldn't list them.
  return f.q || f.author || f.tag || f.sort || (f.category && !category) ? { ...plain, robots: { index: false, follow: true } } : plain
}

/** Published articles only. Writing has its own page (/blogs/write). */
export default async function BlogsPage({ searchParams }: Props) {
  const f = readFilters(await searchParams)
  const picked = !!(f.q || f.category || f.tag || f.author || f.sort)
  const none = { total: 0, items: [] }
  const [facets, listed, featured] = await Promise.all([
    blogFacets(), listArticles({ q: f.q, category: f.category, tag: f.tag, author: f.author, sort: f.sort ?? (f.q ? "relevance" : "new"), page: f.page, size: SIZE }),
    picked || f.page > 1 ? none : listArticles({ featured: "1", size: 3 }),
  ]).catch(() => [null, none, none] as const)
  if (!facets) return <div className={MAIN}><Unavailable /></div>
  const topic = facets.categories.find((c) => c.slug === f.category)
  const used = facets.categories.filter((c) => c.count)
  const writer = f.author ? listed.items[0]?.author.name : null
  // What the editors feature comes first on the first page, and only once.
  const items = [...featured.items, ...listed.items.filter((a) => !featured.items.some((x) => x.id === a.id))]
  return (
    <div className="bg-white font-inter">
      <BlogHero>
        <Link href="/blogs/write" className="inline-flex min-h-13 items-center justify-center gap-2.5 rounded-lg bg-[#A0522D] px-8 text-base font-medium text-white shadow-sm outline-none transition hover:bg-[#8B4513] hover:shadow-md focus-visible:ring-2 focus-visible:ring-[#A0522D] focus-visible:ring-offset-2 sm:text-lg"><PenLine className="size-5" aria-hidden /><T>Write a Blog</T></Link>
      </BlogHero>
      <div className={`${MAIN} min-h-0 pt-0 sm:pt-0 2xl:pt-0`}>
        <BlogSearch filters={f} facets={facets} />
        {used.length > 0 && (
          <nav aria-label="Categories" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:justify-center sm:px-0">
            <Link href="/blogs" aria-current={!f.category ? "page" : undefined} className={btn(f.category ? "plain" : "primary", "min-h-10 shrink-0 px-4")}><T>All</T></Link>
            {used.map((c) => <Link key={c.slug} href={blogsHref({ category: c.slug })} aria-current={c.slug === f.category ? "page" : undefined} className={btn(c.slug === f.category ? "primary" : "plain", "min-h-10 shrink-0 px-4")}><T>{c.name}</T></Link>)}
          </nav>
        )}
        <section aria-labelledby="articles" className="space-y-6">
          <div className={picked ? "flex flex-wrap items-baseline justify-between gap-3" : "sr-only"}>
            <h2 id="articles" className="font-playfair text-2xl font-semibold text-stone-900">{writer ? <T v={{ name: writer }}>{"Articles by {name}"}</T> : f.q ? <T>Search results</T> : topic ? <T>{topic.name}</T> : f.sort === "popular" ? <T>Most read</T> : <T>Latest</T>}</h2>
            {picked && <p className="text-sm text-stone-600" role="status"><T v={{ n: listed.total }}>{"Articles found: {n}"}</T> · <Link href="/blogs" className={LINK}><T>Show all</T></Link></p>}
          </div>
          {topic?.description && !f.q && <p className="max-w-prose text-stone-600"><T>{topic.description}</T></p>}
          {items.length ? <ul className="grid gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3">{items.map((a, i) => <li key={a.id}><ListingCard article={a} eager={i === 0} /></li>)}</ul> : <Empty title={picked ? "No article fits this search" : "No articles yet"}>{picked ? <T>Try fewer words or another category.</T> : <T>The first ones appear here as soon as they are published.</T>}</Empty>}
          <Pager page={f.page} pages={Math.ceil(listed.total / SIZE)} previous={blogsHref(f, { page: f.page - 1 })} next={blogsHref(f, { page: f.page + 1 })} />
        </section>
        {facets.tags.length > 0 && (
          <nav aria-labelledby="topics" className="space-y-3">
            <h2 id="topics" className="font-playfair text-xl font-semibold text-stone-900"><T>Topics</T></h2>
            <ul className="flex flex-wrap gap-2">{facets.tags.map((t) => <li key={t.slug}><Link href={blogsHref({ tag: t.slug })} aria-current={t.slug === f.tag ? "page" : undefined} className={btn(t.slug === f.tag ? "primary" : "plain", "min-h-10 px-4 font-medium")}>{t.name}</Link></li>)}</ul>
          </nav>
        )}
      </div>
    </div>
  )
}
