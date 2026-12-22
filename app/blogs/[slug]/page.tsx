import { cache } from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, permanentRedirect } from "next/navigation"
import { ArticleView } from "@/components/blogs/article-view"
import { BlogGrid } from "@/components/blogs/card"
import { Contents, Progress, Report, Tools } from "@/components/blogs/reading"
import { btn, LINK } from "@/components/research/library/styles"
import { outline } from "@/lib/blogs/doc"
import { blogsHref } from "@/lib/blogs/query"
import { articleData, descriptionOf } from "@/lib/blogs/structured"
import { articleHref, pictureSrc, slugSchema, type Published } from "@/lib/blogs/types"
import { T } from "@/lib/i18n"
import { paperHref, personHref } from "@/lib/research/types"
import { publishedArticle } from "@/lib/server/blog/read"
import { termsIn } from "@/lib/server/blog/terms"
import { SITE_URL } from "@/lib/site"

type Props = { params: Promise<{ slug: string }> }
/** The same page for everybody, made once and kept. Publishing, taking down and editing clear it at once (lib/blogs/actions.ts); what is about the reader is added in the browser. */
export const revalidate = 300
export const generateStaticParams = () => []

const load = cache(async (slug: string): Promise<Published> => {
  if (!slugSchema.safeParse(slug).success) notFound()
  const a = await publishedArticle(slug)
  if (!a) notFound()
  if ("moved" in a) permanentRedirect(articleHref(a.moved))
  return a
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load((await params).slug)
  const [title, description, url] = [a.seoTitle || a.title, descriptionOf(a), articleHref(a.slug)]
  const images = a.cover ? [{ url: pictureSrc(a.cover.id, "og"), width: 1200, height: 630, alt: a.cover.alt || a.title }] : [{ url: "/og/education.png", width: 1200, height: 630, alt: "" }]
  return {
    title, description, alternates: { canonical: url }, authors: [{ name: a.author.name, ...(a.author.slug && { url: personHref(a.author.slug) }) }],
    openGraph: { type: "article", url, siteName: "Kalyan", title, description, images, publishedTime: a.publishedAt, modifiedTime: a.updatedAt, section: a.category?.name, tags: a.tags.map((t) => t.name), ...(a.author.slug && { authors: [`${SITE_URL}${personHref(a.author.slug)}`] }) },
    twitter: { card: "summary_large_image", title, description, images },
  }
}

export default async function ArticlePage({ params }: Props) {
  const a = await load((await params).slug)
  const headings = outline(a.content)
  const terms = await termsIn(a.content)
  return (
    <div className="bg-white font-inter">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleData(a) }} />
      <Progress id={a.id} minutes={a.readingTime} />
      <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm"><Link href="/blogs" className={LINK}><T>Blogs</T></Link></nav>
        <div className={headings.length > 2 ? "grid gap-8 lg:grid-cols-[minmax(0,44rem)_1fr] lg:gap-16" : "mx-auto max-w-[44rem]"}>
          {headings.length > 2 && <aside className="hidden lg:order-2 lg:block"><Contents items={headings} /></aside>}
          <ArticleView
            article={a}
            contents={headings.length > 2 && <Contents items={headings} small />}
            actions={<Tools title={a.title} id={a.id} author={a.author.slug} />}
            after={
              <footer className="mt-12 space-y-8 border-t border-stone-200 pt-8">
                {a.tags.length > 0 && <ul className="flex flex-wrap gap-2">{a.tags.map((t) => <li key={t.slug}><Link href={blogsHref({ tag: t.slug })} className={btn("plain", "min-h-10 px-4 font-medium")}>{t.name}</Link></li>)}</ul>}
                {terms.length > 0 && <section aria-labelledby="terms"><h2 id="terms" className="font-playfair text-xl font-semibold text-stone-900"><T>Terms explained in our library</T></h2><ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">{terms.map((t) => <li key={t.slug}><Link href={`/education/library/${t.slug}`} className={LINK}>{t.term}</Link></li>)}</ul></section>}
                {a.papers.length > 0 && <section aria-labelledby="papers"><h2 id="papers" className="font-playfair text-xl font-semibold text-stone-900"><T>Research papers on these topics</T></h2><ul className="mt-3 space-y-2">{a.papers.map((p) => <li key={p.slug}><Link href={paperHref(p.slug)} className={LINK}>{p.title}</Link></li>)}</ul></section>}
                <Report id={a.id} />
              </footer>
            }
          />
        </div>
        {a.related.length > 0 && <section aria-labelledby="related" className="mt-16 space-y-5"><h2 id="related" className="font-playfair text-2xl font-semibold text-stone-900"><T>Read next</T></h2><BlogGrid items={a.related} /></section>}
      </div>
    </div>
  )
}
