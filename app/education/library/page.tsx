import type { Metadata } from "next"
import { Suspense } from "react"
import { LibraryBrowser } from "@/components/education/library/library-browser"

export const metadata: Metadata = {
  title: "Vedic Astrology Library",
  description: "A searchable library of Vedic astrology: grahas, rashis, bhavas, nakshatras, yogas, doshas, dashas, vargas, Panchang and Muhurta, with sources.",
  alternates: { canonical: "/education/library" },
}

export default function Page() {
  return (
    <Suspense>
      <LibraryBrowser />
    </Suspense>
  )
}
