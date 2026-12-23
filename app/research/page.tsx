import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Unavailable } from "@/components/research/library/kit"
import { PaperCard } from "@/components/research/library/paper-card"
import { PaperSearch } from "@/components/research/library/search"
import { btn, CARD, LINK, MAIN } from "@/components/research/library/styles"
import { T } from "@/lib/i18n"
import { searchHref } from "@/lib/research/search"
import type { Facets, PaperCard as Card } from "@/lib/research/types"
import { tryUser } from "@/lib/server/research/db"

export const metadata: Metadata = {
  title: "Jyotisha Research",
  description: "A library of Vedic astrology research: papers with stated methods, documented review, and profiles of their authors.",
  alternates: { canonical: "/research" },
}
export const dynamic = "force-dynamic"

export default async function ResearchPage() {
  const [facets, newest] = await Promise.all([tryUser<Facets>("research_facets"), tryUser<{ total: number; items: Card[] }>("research_search", { p: {} })])
  return (
    <div className={MAIN}>
      <header className="max-w-3xl">
        <h1 className="font-playfair text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl"><T>Jyotisha Research</T></h1>
        <p className="mt-4 text-lg leading-relaxed text-stone-700"><T>Papers on Vedic astrology with stated methods and sources. Anyone can submit one; every paper is checked by an editor before it appears.</T></p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/research/my" className={btn()}><T>Submit a paper</T></Link>
          <Link href="/research/policies" className={btn("plain")}><T>How papers are reviewed</T></Link>
        </div>
      </header>
      {!facets || !newest ? (
        <Unavailable />
      ) : (
        <>
          <PaperSearch filters={{}} facets={facets} />
          {newest.items.length > 0 && (
            <section>
              <div className="mb-4 flex items-baseline justify-between gap-4">
                <h2 className="font-playfair text-2xl font-semibold text-stone-900"><T>New papers</T></h2>
                <Link href="/research/research-papers" className={`${LINK} text-sm`}><T>All papers</T></Link>
              </div>
              <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{newest.items.slice(0, 6).map((p) => <li key={p.id}><PaperCard paper={p} /></li>)}</ul>
            </section>
          )}
          <section>
            <h2 className="mb-4 font-playfair text-2xl font-semibold text-stone-900"><T>Subjects</T></h2>
            <ul className={`${CARD} grid overflow-hidden sm:grid-cols-2 lg:grid-cols-3`}>
              {facets.categories.map((c) => (
                <li key={c.slug} className="-mb-px -mr-px border-b border-r border-stone-200">
                  <Link href={searchHref({ category: c.slug })} className="flex h-full items-start justify-between gap-3 p-5 hover:bg-amber-50/60">
                    <span>
                      <span className="block font-semibold text-stone-900"><T>{c.name}</T></span>
                      {c.description && <span className="mt-1 block text-sm text-stone-600"><T>{c.description}</T></span>}
                    </span>
                    <span className="text-sm tabular-nums text-stone-600">{c.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <section>
        <h2 className="mb-4 font-playfair text-2xl font-semibold text-stone-900"><T>More to read</T></h2>
        <ul className="flex flex-wrap gap-3">
          <li><Link href="/research/blogs" className={btn("plain")}><T>Blogs</T><ArrowRight aria-hidden /></Link></li>
          <li><Link href="/research/aiblogs" className={btn("plain")}><T>AI Blogs</T><ArrowRight aria-hidden /></Link></li>
        </ul>
      </section>
    </div>
  )
}
