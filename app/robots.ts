import type { MetadataRoute } from "next"
import { IS_PRODUCTION_DEPLOYMENT, SITE_URL } from "@/lib/site"

export default function robots(): MetadataRoute.Robots {
  if (!IS_PRODUCTION_DEPLOYMENT) {
    // Keep preview and local deployments out of search indexes.
    return { rules: [{ userAgent: "*", disallow: "/" }] }
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/dashboard", "/settings", "/profile", "/welcome", "/KundliCloud", "/Cart", "/paper-view", "/SavedPaper", "/research/my", "/admin", "/account", "/network", "/notifications", "/projects/new", "/projects/mine", "/blogs/write", "/blogs/new", "/blogs/edit"],
      },
    ],
    sitemap: [`${SITE_URL}/sitemap.xml`],
    host: SITE_URL,
  }
}
