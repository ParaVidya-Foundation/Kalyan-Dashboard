import type { Metadata } from "next"
import { Suspense } from "react"
import { LibraryBrowser } from "@/components/education/library/library-browser"
import { LibraryIndex } from "@/components/education/library/library-index"
import { pageMetadata } from "@/lib/seo"

/** Filters live in the query string; every filtered view keeps this one canonical address. */
export const metadata: Metadata = pageMetadata({
  title: "Vedic Astrology Library",
  description: "A searchable library of Vedic astrology: grahas, rashis, bhavas, nakshatras, yogas, doshas, dashas, vargas, Panchang and Muhurta, with sources.",
  path: "/education/library",
  image: "education",
})

export default function Page() {
  return (
    <Suspense fallback={<LibraryIndex />}>
      <LibraryBrowser />
    </Suspense>
  )
}
