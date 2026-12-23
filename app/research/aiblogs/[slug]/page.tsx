import { cache } from "react"
import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import AICategories from "@/components/research/aiblogs/AIBlogPage/aicategories"
import AIRecentPosts from "@/components/research/aiblogs/AIBlogPage/airecentpost"
import AIBlogRelatedPosts from "@/components/research/aiblogs/AIBlogPage/airelatedpost"
import { AiArticle, cardOf } from "@/components/research/aiblogs/published"
import { DESKS } from "@/lib/blogs/desks"
import { articleData, descriptionOf } from "@/lib/blogs/structured"
import { pictureSrc, slugSchema, type Published } from "@/lib/blogs/types"
import { aiArticle, aiArticles } from "@/lib/server/blog/read"

type Props = { params: Promise<{ slug: string }> }
/** One page for everybody, kept until something is published, changed or taken down (lib/blogs/actions.ts). */
export const revalidate = 300
export const generateStaticParams = () => []

const load = cache(async (slug: string): Promise<Published> => {
  if (!slugSchema.safeParse(slug).success) notFound()
  const a = await aiArticle(slug)
  if (!a) notFound()
  if ("moved" in a) permanentRedirect(DESKS.ai.article(a.moved))
  return a
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load((await params).slug)
  const [title, description, url] = [a.seoTitle || a.title, descriptionOf(a), DESKS.ai.article(a.slug)]
  const images = [a.cover ? { url: pictureSrc(a.cover.id, "og", true), width: 1200, height: 630, alt: a.cover.alt || a.title } : { url: "/og/education.png", width: 1200, height: 630, alt: "" }]
  return {
    title, description, alternates: { canonical: url }, authors: [{ name: a.author.name }],
    openGraph: { type: "article", url, siteName: "Kalyan", title, description, images, publishedTime: a.publishedAt, modifiedTime: a.updatedAt, section: a.category?.name, tags: a.tags.map((t) => t.name) },
    twitter: { card: "summary_large_image", title, description, images },
  }
}

/** The design of the AI Blogs article page (AIBlogPage), with a published article in it. */
export default async function AIArticlePage({ params }: Props) {
  const a = await load((await params).slug)
  const all = await aiArticles().catch(() => [])
  const recent = all.filter((x) => x.id !== a.id).slice(0, 4).map(cardOf)
  const topics = [...new Set(all.flatMap((x) => (x.category ? [x.category.name] : [])))]
  return (
    <div className="bg-white text-black antialiased">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: articleData(a, "ai") }} />
      <section className="px-4 sm:px-10 lg:px-12 xl:px-20 py-10">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0"><AiArticle article={a} /></div>
          <aside className="min-w-0 space-y-8 lg:sticky lg:top-24 lg:self-start">
            <AIRecentPosts posts={recent} />
            <AICategories topics={topics} />
          </aside>
        </div>
      </section>
      <AIBlogRelatedPosts posts={a.related.map(cardOf)} />
    </div>
  )
}
