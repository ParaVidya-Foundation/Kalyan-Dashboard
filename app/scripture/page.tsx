import type { Metadata } from "next"
import { ScriptureChat } from "@/components/scripture/chat"
import { SCHOOL_IDS } from "@/lib/scripture/catalog"
import { MAX_QUESTION } from "@/lib/scripture/types"
import { getBookManager } from "@/lib/server/books/library"
import { createScriptureStore } from "@/lib/server/scripture/store"

export const metadata: Metadata = { title: "Scripture AI", description: "Ask the Bhagavad Gita in English or Hindi. Every answer shows the Sanskrit verse, its translation, the commentary and its source.", alternates: { canonical: "/scripture" } }
export const dynamic = "force-dynamic"

/** `?work=` chooses the text to ask, `?q=` fills in a question; it is not asked until the reader sends it. */
export default async function ScripturePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q, work } = await searchParams
  const staff = !!(await getBookManager().catch(() => null))
  // Without the library the page still opens; asking then explains what is wrong.
  const { works, editions } = await createScriptureStore(null, staff).library().catch(() => ({ works: [], editions: [] }))
  const loaded = works.filter((w) => editions.some((e) => e.work === w.slug)).map(({ slug, title }) => ({ slug, title }))
  const chosen = loaded.find((w) => w.slug === work)?.slug ?? ""
  return (
    <ScriptureChat
      key={chosen}
      works={loaded}
      initialWork={chosen}
      schools={SCHOOL_IDS.filter((s) => editions.some((e) => e.school === s))}
      initialQuestion={typeof q === "string" ? q.slice(0, MAX_QUESTION) : ""}
    />
  )
}
