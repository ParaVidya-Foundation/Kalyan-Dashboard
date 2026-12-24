import type { Metadata } from "next"
import { cache } from "react"
import { notFound } from "next/navigation"
import { ScriptureChapter } from "@/components/scripture/chapter"
import { Unavailable } from "@/components/scripture/unavailable"
import { verseCards } from "@/lib/server/scripture/chat"
import { createScriptureStore } from "@/lib/server/scripture/store"

export const dynamic = "force-dynamic"
type Props = { params: Promise<{ work: string; chapter: string }> }

/** Undefined when the database can't be read, null when there is no such chapter. */
const read = cache(async (slug: string, number: string) => {
  if (!/^[a-z0-9-]{2,80}$/.test(slug) || !/^[1-9]\d{0,3}$/.test(number)) return null
  try {
    const store = createScriptureStore()
    const chapter = Number(number)
    const [library, hits] = await Promise.all([store.library(), store.chapter(slug, chapter)])
    const work = library.works.find((w) => w.slug === slug)
    if (!work || !hits.length) return null
    const verses = [...new Set(hits.flatMap((h) => h.verses))]
    return { work, chapter, verses: await verseCards(verses.map((verse) => ({ work: slug, verse })), hits, library, store) }
  } catch (error) {
    console.error("[scripture]", error)
  }
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { work, chapter } = await params
  const found = await read(work, chapter)
  if (!found) return { title: "Scripture library" }
  return { title: `${found.work.title}, chapter ${found.chapter}`, description: `Chapter ${found.chapter} of the ${found.work.title}: Sanskrit text, transliteration, translation and commentary, each with its source.`, alternates: { canonical: `/scripture/${work}/${chapter}` } }
}

export default async function ChapterPage({ params }: Props) {
  const { work, chapter } = await params
  const found = await read(work, chapter)
  if (found === null) notFound()
  if (!found) return <Unavailable />
  return <ScriptureChapter work={work} title={found.work.title} chapter={found.chapter} chapters={found.work.chapters.length} verses={found.verses} />
}
