import type { Metadata } from "next"
import Link from "next/link"
import { PenLine } from "lucide-react"
import { BlogCard, BlogGrid } from "@/components/blogs/card"
import { BlogSearch } from "@/components/blogs/search"
import { Empty, Heading, Unavailable } from "@/components/research/library/kit"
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

export default async function BlogsPage({ searchParams }: Props) {
  const f = readFilters(await searchParams)
  const picked = !!(f.q || f.category || f.tag || f.author || f.sort)
  const front = !picked && f.page === 1
  const none = { total: 0, items: [] }
  const [facets, latest, featured, popular] = await Promise.all([
    blogFacets(), listArticles({ q: f.q, category: f.category, tag: f.tag, author: f.author, sort: f.sort ?? (f.q ? "relevance" : "new"), page: f.page, size: SIZE }),
    front ? listArticles({ featured: "1", size: 3 }) : none, front ? listArticles({ sort: "popular", size: 3 }) : none,
  ]).catch(() => [null, none, none, none] as const)
  if (!facets) return <div className={MAIN}><Unavailable /></div>
  const topic = facets.categories.find((c) => c.slug === f.category)
  const used = facets.categories.filter((c) => c.count)
  const writer = f.author ? latest.items[0]?.author.name : null
  const [first, ...more] = featured.items
  return (
    <div className={MAIN}>
      <Heading title={topic && !f.q ? topic.name : "Blogs"} action={<Link href="/blogs/write" className={btn("plain")}><PenLine aria-hidden /><T>Write</T></Link>}>
        {topic?.description && !f.q ? <T>{topic.description}</T> : <T>Articles on Vedic astrology, its sources and its practice, written by named authors and read by editors.</T>}
      </Heading>
      <BlogSearch filters={f} facets={facets} />
      {used.length > 0 && (
        <nav aria-label="Categories" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <Link href="/blogs" aria-current={!f.category ? "page" : undefined} className={btn(f.category ? "plain" : "primary", "min-h-10 shrink-0 px-4")}><T>All</T></Link>
          {used.map((c) => <Link key={c.slug} href={blogsHref({ category: c.slug })} aria-current={c.slug === f.category ? "page" : undefined} className={btn(c.slug === f.category ? "primary" : "plain", "min-h-10 shrink-0 px-4")}><T>{c.name}</T></Link>)}
        </nav>
      )}
      {first && (
        <section aria-labelledby="featured" className="space-y-5">
          <h2 id="featured" className="font-playfair text-2xl font-semibold text-stone-900"><T>Featured</T></h2>
          <BlogCard article={first} wide eager />
          {more.length > 0 && <div className="grid gap-5 sm:grid-cols-2">{more.map((a) => <BlogCard key={a.id} article={a} />)}</div>}
        </section>
      )}
      <section aria-labelledby="latest" className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="latest" className="font-playfair text-2xl font-semibold text-stone-900">{writer ? <T v={{ name: writer }}>{"Articles by {name}"}</T> : f.q ? <T>Search results</T> : f.sort === "popular" ? <T>Most read</T> : <T>Latest</T>}</h2>
          {picked && <p className="text-sm text-stone-600" role="status"><T v={{ n: latest.total }}>{"Articles found: {n}"}</T> · <Link href="/blogs" className={LINK}><T>Show all</T></Link></p>}
        </div>
        {latest.items.length ? <BlogGrid items={latest.items} /> : <Empty title={picked ? "No article fits this search" : "No articles yet"}>{picked ? <T>Try fewer words or another category.</T> : <T>The first ones appear here as soon as they are published.</T>}</Empty>}
        <Pager page={f.page} pages={Math.ceil(latest.total / SIZE)} previous={blogsHref(f, { page: f.page - 1 })} next={blogsHref(f, { page: f.page + 1 })} />
      </section>
      {popular.items.length > 0 && (
        <section aria-labelledby="popular" className="space-y-5">
          <h2 id="popular" className="font-playfair text-2xl font-semibold text-stone-900"><T>Most read this month</T></h2>
          <BlogGrid items={popular.items} />
        </section>
      )}
      {facets.tags.length > 0 && (
        <nav aria-labelledby="topics" className="space-y-3">
          <h2 id="topics" className="font-playfair text-xl font-semibold text-stone-900"><T>Topics</T></h2>
          <ul className="flex flex-wrap gap-2">{facets.tags.map((t) => <li key={t.slug}><Link href={blogsHref({ tag: t.slug })} aria-current={t.slug === f.tag ? "page" : undefined} className={btn(t.slug === f.tag ? "primary" : "plain", "min-h-10 px-4 font-medium")}>{t.name}</Link></li>)}</ul>
        </nav>
      )}
    </div>
  )
}
