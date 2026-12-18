import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"
import { paperHref, personHref } from "@/lib/research/types"
import { publishedEntries } from "@/lib/server/library"
import { asServer } from "@/lib/server/research/db"

/** Papers appear without a new build. */
export const revalidate = 3600

const DIVISIONAL = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 27, 30, 40, 45, 60]

/** Fixed pages. Their last change isn't recorded anywhere, so no `lastModified` is claimed. */
const ROUTES = [
  "/",
  "/match-making",
  "/education",
  "/education/library",
  "/education/Books",
  "/education/test",
  "/education/test/Roadmap",
  "/research",
  "/research/blogs",
  "/research/aiblogs",
  "/research/research-papers",
  "/people",
  "/projects",
  "/research/policies",
  "/store",
  "/store/gems",
  "/store/poster",
  "/store/accessories",
  "/charts/planets",
  "/charts/houses",
  "/charts/aspects",
  "/charts/yogas",
  ...DIVISIONAL.map((d) => `/charts/d${d}`),
  "/panchang",
  "/muhurta",
  "/dasha",
  "/dasha/vimshottari",
  "/dasha/yogini",
  "/dasha/chara",
  "/dasha/varshphal",
  "/contact",
  "/privacy",
  "/terms",
]

type Listed = { slug: string; at: string }[]

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Without a database (or before its migrations) the fixed pages are still listed.
  const research = await asServer<{ papers: Listed; people: Listed; posts: Listed }>("research_sitemap").catch(() => ({ papers: [], people: [], posts: [] }))
  const listed = (items: Listed, href: (slug: string) => string): MetadataRoute.Sitemap => items.map(({ slug, at }) => ({ url: `${SITE_URL}${href(slug)}`, lastModified: new Date(at) }))
  const library = await publishedEntries()
  return [
    ...ROUTES.map((route) => ({
      url: `${SITE_URL}${route}`,
      changeFrequency: "weekly" as const,
      priority: route === "/" ? 1 : 0.7,
    })),
    ...library.map(({ slug, updatedAt }) => ({ url: `${SITE_URL}/education/library/${slug}`, ...(updatedAt && { lastModified: new Date(updatedAt) }) })),
    ...listed(research.papers, paperHref),
    ...listed(research.people, personHref),
    ...listed(research.posts, (slug) => `/research/posts/${slug}`),
  ]
}
