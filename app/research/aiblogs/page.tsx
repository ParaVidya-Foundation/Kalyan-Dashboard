import type { Metadata } from "next"
import { cardOf } from "@/components/research/aiblogs/published"
import AIBlogsView from "@/components/research/aiblogs/view"
import { DESKS } from "@/lib/blogs/desks"
import { aiArticles } from "@/lib/server/blog/read"
import { SITE_URL } from "@/lib/site"

const TITLE = "AI Blogs"
const DESCRIPTION = "Explore insights, experiments, and ideas blending AI with Vedic Astrology."
export const metadata: Metadata = { title: TITLE, description: DESCRIPTION, alternates: { canonical: DESKS.ai.list }, openGraph: { type: "website", url: DESKS.ai.list, siteName: "Kalyan", title: TITLE, description: DESCRIPTION, images: [{ url: "/og/education.png", width: 1200, height: 630, alt: "" }] } }
/** The same page for everybody. Publishing clears it at once (lib/blogs/actions.ts); the time is for articles with a later date. */
export const revalidate = 60

export default async function AIBlogsPage() {
  // Without a database the page still stands, with its placeholders.
  const articles = await aiArticles().catch(() => [])
  const data = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: "AI Research Blogs", description: DESCRIPTION, url: `${SITE_URL}${DESKS.ai.list}`,
    ...(articles.length && { hasPart: articles.slice(0, 20).map((a) => ({ "@type": "BlogPosting", headline: a.title.slice(0, 110), url: `${SITE_URL}${DESKS.ai.article(a.slug)}`, datePublished: a.publishedAt })) }),
  }
  return (
    <>
      <AIBlogsView posts={articles.map(cardOf)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
    </>
  )
}
