import Link from "next/link"
import { notFound } from "next/navigation"
import { z } from "zod"
import { ArticleBody } from "@/components/blogs/article-body"
import { ArticleView } from "@/components/blogs/article-view"
import { ReviewActions } from "@/components/blogs/desk/review"
import { BlogStatus } from "@/components/blogs/studio/mine"
import { Pill, Section, When } from "@/components/research/library/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { PUBLISHING, STATUS, type Choices, type DeskArticle, type Status } from "@/lib/blogs/types"
import { personHref, REPORT_REASONS } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

const DECISION = { approved: "Approved", revision: "Asked for changes", rejected: "Not accepted", unpublished: "Taken down", archived: "Archived", deleted: "Moved to the trash" } as const

export default async function DeskArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [a, choices] = await Promise.all([asUser<DeskArticle | null>("blog_desk_article", { p_id: id }), asUser<Choices>("blog_choices")])
  if (!a) notFound()
  const category = choices.categories.find((c) => c.id === a.category)
  const row = "flex justify-between gap-4 py-2"
  return (
    <>
      <div className="space-y-4">
        <Link href="/admin/blogs" className={`${LINK} text-sm`}>All articles</Link>
        <div className="flex flex-wrap items-center gap-2"><BlogStatus status={a.status} />{a.deleted && <Pill>In the trash</Pill>}{a.featured && <Pill>Featured</Pill>}{a.held && <Pill tone="bg-amber-50 text-amber-900 ring-amber-300">Needs a review before it can go online again</Pill>}{a.own && <Pill>Your own article</Pill>}</div>
        <ReviewActions article={a} />
      </div>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className={`${CARD} min-w-0 p-5 sm:p-10`}>
          <ArticleView article={{ ...a, title: a.title || "Untitled", cover: a.cover && a.pictures[a.cover] ? { id: a.cover, alt: a.coverAlt, ...a.pictures[a.cover] } : null, category: category ? { slug: category.slug, name: category.name } : null, author: { name: a.author.name, slug: a.author.slug, headline: null, photo: null, verified: false }, publishedAt: a.live?.at ?? null, updatedAt: null }} />
          {a.published && (
            <details className="mt-10 border-t border-stone-200 pt-6"><summary className="cursor-pointer font-semibold">The version readers see now</summary><p className="mt-4 font-playfair text-2xl font-semibold">{a.published.title}</p><ArticleBody doc={a.published.content} pictures={a.published.pictures} className="mt-4" /></details>
          )}
        </div>
        <div className="space-y-6">
          <Section title="Details">
            <dl className="divide-y divide-stone-200 text-sm">
              <div className={row}><dt className="text-stone-600">Author</dt><dd className="text-right"><Link href={personHref(a.author.slug)} className={LINK}>{a.author.name}</Link><br /><Link href={`/admin/blogs/authors?q=${encodeURIComponent(a.author.slug)}`} className={LINK}>{PUBLISHING[a.publishing]}</Link></dd></div>
              <div className={row}><dt className="text-stone-600">Address</dt><dd className="min-w-0 break-all text-right">/blogs/{a.slug}</dd></div>
              <div className={row}><dt className="text-stone-600">Length</dt><dd>{a.wordCount} words</dd></div>
              <div className={row}><dt className="text-stone-600">Reads</dt><dd>{a.reads}</dd></div>
              <div className={row}><dt className="text-stone-600">Created</dt><dd><When at={a.createdAt} time /></dd></div>
              <div className={row}><dt className="text-stone-600">Edited</dt><dd><When at={a.updatedAt} time /></dd></div>
              {a.scheduledAt && <div className={row}><dt className="text-stone-600">Goes online</dt><dd><When at={a.scheduledAt} time /></dd></div>}
              <div className={row}><dt className="text-stone-600">Tags</dt><dd className="text-right">{a.tags.join(", ") || "None"}</dd></div>
              <div className="py-2"><dt className="text-stone-600">For search engines</dt><dd className="mt-1">{a.seoTitle || a.title}<br /><span className="text-stone-600">{a.seoDescription || a.excerpt || "Made from the text"}</span></dd></div>
            </dl>
          </Section>
          {a.reports.length > 0 && <Section title="Reports" action={<Link href="/admin/blogs/reports" className={`${LINK} text-sm`}>Handle</Link>}><ul className="space-y-3 text-sm">{a.reports.map((r) => <li key={r.id}><p className="font-medium">{REPORT_REASONS[r.reason]} <span className="font-normal text-stone-600">({r.status}, <When at={r.at} />)</span></p><p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{r.description}</p></li>)}</ul></Section>}
          {a.reviews.length > 0 && <Section title="Decisions"><ul className="space-y-3 text-sm">{a.reviews.map((r, i) => <li key={i}><p className="font-medium">{DECISION[r.decision]} <span className="font-normal text-stone-600"><When at={r.at} time /></span></p>{r.feedback && <p className="mt-1 whitespace-pre-wrap break-words text-stone-700">{r.feedback}</p>}</li>)}</ul></Section>}
          {a.log.length > 0 && <Section title="Log"><ul className="space-y-2 text-sm">{a.log.map((l, i) => <li key={i}>{l.admin ?? "Former administrator"}: {l.action}{l.from !== l.to && l.to && `, ${STATUS[l.from as Status] ?? l.from ?? "new"} to ${STATUS[l.to as Status] ?? l.to}`}<br /><span className="text-stone-600"><When at={l.at} time /></span></li>)}</ul></Section>}
        </div>
      </div>
    </>
  )
}
