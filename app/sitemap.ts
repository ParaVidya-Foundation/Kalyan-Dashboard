import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"
import { ENTRIES } from "@/lib/library"

const DIVISIONAL = [1, 2, 3, 4, 7, 9, 10, 12, 16, 20, 24, 30, 45, 60]

const ROUTES = [
  "/",
  "/match-making",
  "/education",
  "/education/library",
  ...ENTRIES.map((e) => `/education/library/${e.slug}`),
  "/education/Books",
  "/education/test",
  "/research",
  "/research/blogs",
  "/research/aiblogs",
  "/research/research-papers",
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

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()
  return ROUTES.map((route) => ({
    url: `${SITE_URL}${route}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: route === "/" ? 1 : 0.7,
  }))
}
