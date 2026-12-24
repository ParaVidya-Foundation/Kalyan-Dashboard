"use client"

import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { useTr } from "@/lib/i18n"
import type { VerseCard as Verse } from "@/lib/scripture/types"
import { BUTTON } from "./frame"
import { VerseCard } from "./verse-card"

/** One chapter, for reading. Commentaries open under each verse. */
export function ScriptureChapter({ work, title, chapter, chapters, verses }: { work: string; title: string; chapter: number; chapters: number; verses: Verse[] }) {
  const tr = useTr()
  const step = (
    <nav aria-label={tr("Chapters")} className="flex justify-between gap-2">
      {chapter > 1 ? <Link href={`/scripture/${work}/${chapter - 1}`} className={BUTTON}><ChevronLeft aria-hidden />{tr("Chapter {n}", { n: chapter - 1 })}</Link> : <span />}
      {chapter < chapters && <Link href={`/scripture/${work}/${chapter + 1}`} className={BUTTON}>{tr("Chapter {n}", { n: chapter + 1 })}<ChevronRight aria-hidden /></Link>}
    </nav>
  )
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-playfair text-3xl font-semibold sm:text-4xl">{title}: {tr("Chapter {n}", { n: chapter })}</h1>
        <p className="mt-2 text-[var(--s-muted)]">{tr("{n} verses", { n: verses.length })}</p>
      </header>
      {step}
      {verses.map((v) => <VerseCard key={v.verse} verse={v} heading="h2" linked={false} />)}
      {step}
    </div>
  )
}
