import type { Metadata } from "next"
import Link from "next/link"
import { PaperHeroSection } from "@/components/research/paper/PaperHeroSection"
import { Empty, Unavailable } from "@/components/research/library/kit"
import { PaperCard } from "@/components/research/library/paper-card"
import { Pager, PaperSearch } from "@/components/research/library/search"
import { btn, LINK, MAIN } from "@/components/research/library/styles"
import { T } from "@/lib/i18n"
import { filtersOf, pageOf, searchHref } from "@/lib/research/search"
import type { Facets, PaperCard as Card } from "@/lib/research/types"
import { tryUser } from "@/lib/server/research/db"

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }
export const dynamic = "force-dynamic"

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const filters = filtersOf(await searchParams)
  const only = Object.keys(filters).every((k) => k === "category" || k === "page")
  const subject = only && filters.category ? (await tryUser<Facets>("research_facets").catch(() => null))?.categories.find((c) => c.slug === filters.category) : null
  return {
    title: subject ? `${subject.name} research papers` : "Vedic Astrology Research Papers",
    description: subject?.description ?? "Search research papers on Jyotisha by subject, method, licence and review.",
    alternates: { canonical: searchHref(subject ? { category: subject.slug } : {}, pageOf(filters.page) > 1 ? { page: filters.page } : {}) },
    // Subjects get their own place in search engines; every other mix of filters doesn't.
    ...(only ? {} : { robots: { index: false, follow: true } }),
  }
}

export default async function PapersPage({ searchParams }: Props) {
  const filters = filtersOf(await searchParams)
  const page = pageOf(filters.page)
  const [facets, found] = await Promise.all([tryUser<Facets>("research_facets"), tryUser<{ total: number; items: Card[] }>("research_search", { p: { ...filters, page } })])
  const pages = Math.ceil((found?.total ?? 0) / 12)
  return (
    <>
      <PaperHeroSection filters={filters} />
      <div className={MAIN}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-playfair text-3xl font-semibold tracking-tight text-stone-900"><T>Research papers</T></h2>
        <Link href="/research/my" className={btn()}><T>Submit your Paper</T></Link>
      </div>
      {!facets || !found ? (
        <Unavailable />
      ) : (
        <>
          <PaperSearch filters={filters} facets={facets} />
          {found.items.length ? (
            <>
              <p className="text-sm text-stone-600" role="status"><T v={{ n: found.total }}>{found.total === 1 ? "1 paper" : "{n} papers"}</T></p>
              <ul className="grid gap-4 md:grid-cols-2">{found.items.map((p) => <li key={p.id}><PaperCard paper={p} /></li>)}</ul>
              <Pager page={page} pages={pages} previous={searchHref(filters, { page: String(page - 1) })} next={searchHref(filters, { page: String(page + 1) })} />
            </>
          ) : facets.total ? (
            <Empty title="No papers match"><T>Try fewer words or another subject.</T> <Link href="/research/research-papers" className={LINK}><T>All papers</T></Link></Empty>
          ) : (
            <Empty title="No papers published yet">
              <p><T>The library opens with its first approved paper. Yours could be it.</T></p>
              <Link href="/research/my" className={btn("primary", "mt-5")}><T>Submit a paper</T></Link>
            </Empty>
          )}
        </>
      )}
      </div>
    </>
  )
}
