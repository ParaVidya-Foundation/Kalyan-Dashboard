import type { Metadata } from "next"
import { cache } from "react"
import { notFound } from "next/navigation"
import { ScriptureChapter } from "@/components/scripture/chapter"
import { Unavailable } from "@/components/scripture/unavailable"
import { verseCards } from "@/lib/server/scripture/chat"
import { PAGED } from "@/lib/scripture/refs"
import { createScriptureStore } from "@/lib/server/scripture/store"

export const dynamic = "force-dynamic"
type Props = { params: Promise<{ work: string; chapter: string }>; searchParams: Promise<{ page?: string | string[] }> }

/** Undefined when the database can't be read, null when there is no such chapter. */
const read = cache(async (slug: string, number: string, wanted: string) => {
  if (!/^[a-z0-9-]{2,80}$/.test(slug) || !/^[1-9]\d{0,3}$/.test(number) || !/^[1-9]\d{0,2}$/.test(wanted)) return null
  try {
    const store = createScriptureStore()
    const chapter = Number(number)
    const [library, hits] = await Promise.all([store.library(), store.chapter(slug, chapter)])
    const work = library.works.find((w) => w.slug === slug)
    if (!work || !hits.length) return null
    const all = [...new Set(hits.flatMap((h) => h.verses))]
    // Pages follow the numbers of the verses, not their count: a book may leave some out.
    const size = PAGED[slug]
    const pages = size ? Math.ceil(Number(all.at(-1)!.split(".").pop()) / size) : 1
    const page = Number(wanted)
    if (page > pages) return null
    const verses = size ? all.filter((v) => Math.ceil(Number(v.split(".").pop()) / size) === page) : all
    return { work, chapter, page, pages, verses: await verseCards(verses.map((verse) => ({ work: slug, verse })), hits, library, store) }
  } catch (error) {
    console.error("[scripture]", error)
  }
})

const pageOf = async (search: Props["searchParams"]) => {
  const { page } = await search
  return typeof page === "string" ? page : "1"
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { work, chapter } = await params
  const found = await read(work, chapter, await pageOf(searchParams))
  if (!found) return { title: "Scriptures" }
  const part = found.pages > 1 ? `, part ${found.page}` : ""
  const sanskrit = found.verses.some((v) => v.sanskrit) ? "Sanskrit text, transliteration, " : ""
  return { title: `${found.work.title}, chapter ${found.chapter}${part}`, description: `Chapter ${found.chapter}${part} of the ${found.work.title}: ${sanskrit}translation and commentary, each with its source.`, alternates: { canonical: `/education/scriptures/${work}/${chapter}${found.page > 1 ? `?page=${found.page}` : ""}` } }
}

export default async function ChapterPage({ params, searchParams }: Props) {
  const { work, chapter } = await params
  const found = await read(work, chapter, await pageOf(searchParams))
  if (found === null) notFound()
  if (!found) return <Unavailable />
  return <ScriptureChapter work={work} title={found.work.title} chapter={found.chapter} chapters={found.work.chapters.length} page={found.page} pages={found.pages} verses={found.verses} />
}
