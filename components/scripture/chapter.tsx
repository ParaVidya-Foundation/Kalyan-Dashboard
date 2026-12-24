"use client"

import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useTr } from "@/lib/i18n"
import type { VerseCard as Verse } from "@/lib/scripture/types"
import { BUTTON } from "./frame"
import { VerseCard } from "./verse-card"

/** One chapter, for reading. Commentaries open under each verse. */
export function ScriptureChapter({ work, title, chapter, chapters, page, pages, verses }: { work: string; title: string; chapter: number; chapters: number; page: number; pages: number; verses: Verse[] }) {
  const tr = useTr()
  const step = (
    <nav aria-label={tr("Chapters")} className="flex justify-between gap-2">
      {chapter > 1 ? <Link href={`/education/scriptures/${work}/${chapter - 1}`} className={BUTTON}><ChevronLeft aria-hidden />{tr("Chapter {n}", { n: chapter - 1 })}</Link> : <span />}
      {chapter < chapters && <Link href={`/education/scriptures/${work}/${chapter + 1}`} className={BUTTON}>{tr("Chapter {n}", { n: chapter + 1 })}<ChevronRight aria-hidden /></Link>}
    </nav>
  )
  const at = (n: number) => `/education/scriptures/${work}/${chapter}${n > 1 ? `?page=${n}` : ""}`
  const turn = pages > 1 && (
    <nav aria-label={tr("Pages")} className="flex items-center justify-between gap-2">
      {page > 1 ? <Link href={at(page - 1)} className={BUTTON}><ChevronLeft aria-hidden />{tr("Previous page")}</Link> : <span />}
      <span className="text-sm text-[var(--s-muted)]">{tr("Page {page} of {pages}", { page, pages })}</span>
      {page < pages ? <Link href={at(page + 1)} className={BUTTON}>{tr("Next page")}<ChevronRight aria-hidden /></Link> : <span />}
    </nav>
  )
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-playfair text-3xl font-semibold sm:text-4xl">{title}: {tr("Chapter {n}", { n: chapter })}</h1>
        {pages === 1 && <p className="mt-2 text-[var(--s-muted)]">{tr("{n} verses", { n: verses.length })}</p>}
      </header>
      {step}
      {turn}
      {verses.map((v) => <VerseCard key={v.verse} verse={v} heading="h2" linked={false} />)}
      {turn}
      {step}
    </div>
  )
}
