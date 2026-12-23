"use client"

import EduHeroSection from "@/components/education/Book/eduhero"
import { useTr } from "@/lib/i18n"

/** The heading of the education page, in the reader's language. The hero itself takes plain text. */
export function EducationHero() {
  const tr = useTr()
  return (
    <EduHeroSection
      title={tr("Learn")}
      highlight={tr("Vedic Astrology")}
      subtitle={tr("Look up terms in the library, follow a study roadmap and test what you know.")}
      searchPath="/education/library"
      searchPlaceholder={tr("Search planets, houses, yogas...")}
      searchButton={tr("Search library")}
    />
  )
}
