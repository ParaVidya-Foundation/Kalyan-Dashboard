import type { Metadata } from "next"

const IMAGES = {
  kundli: { url: "/og/kundli.png", alt: "A North Indian Vedic birth chart" },
  matchMaking: { url: "/og/match-making.png", alt: "Kundli matching with a North Indian birth chart" },
  education: { url: "/og/education.png", alt: "Learn Vedic astrology, with a North Indian birth chart" },
} as const

/** `openGraph` and `twitter` of a page replace the layout's whole, so every page needs its own full set. */
export function pageMetadata({ title, description, path, image, type = "website" }: { title: string; description: string; path: string; image: keyof typeof IMAGES; type?: "website" | "article" }): Metadata {
  const picture = { ...IMAGES[image], width: 1200, height: 630 }
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type, url: path, siteName: "Kalyan", locale: "en_US", title, description, images: [picture] },
    twitter: { card: "summary_large_image", title, description, images: [picture] },
  }
}
