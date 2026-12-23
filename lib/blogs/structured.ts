import { DESKS, type DeskName } from "./desks"
import { personHref } from "@/lib/research/types"
import { SITE_URL } from "@/lib/site"
import { blogsHref } from "./query"
import { pictureSrc, type Published } from "./types"

export const descriptionOf = (a: Published) => a.seoDescription || a.excerpt
/** What search engines are told, ready for a script element: "<" can't end it early. */
export const articleData = (a: Published, desk: DeskName = "blog") =>
  JSON.stringify([
    {
      "@context": "https://schema.org", "@type": "BlogPosting", headline: a.title.slice(0, 110), description: descriptionOf(a), url: `${SITE_URL}${DESKS[desk].article(a.slug)}`, mainEntityOfPage: `${SITE_URL}${DESKS[desk].article(a.slug)}`, datePublished: a.publishedAt, dateModified: a.updatedAt, wordCount: a.wordCount,
      author: { "@type": "Person", name: a.author.name, ...(a.author.slug && { url: `${SITE_URL}${personHref(a.author.slug)}` }) }, publisher: { "@type": "Organization", name: "Kalyan", url: SITE_URL },
      ...(a.cover && { image: [`${SITE_URL}${pictureSrc(a.cover.id, "og", a.cover.ai)}`] }), ...(a.category && { articleSection: a.category.name }), ...(a.tags.length && { keywords: a.tags.map((t) => t.name).join(", ") }), ...(a.references.length && { citation: a.references.map((r) => r.text || r.url) }),
    },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [desk === "ai" ? ["AI Blogs", DESKS.ai.list] : ["Blogs", "/blogs"], ...(a.category && desk === "blog" ? [[a.category.name, blogsHref({ category: a.category.slug })]] : []), [a.title, DESKS[desk].article(a.slug)]].map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: `${SITE_URL}${path}` })) },
  ]).replace(/</g, "\\u003c")
