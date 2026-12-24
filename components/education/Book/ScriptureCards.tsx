"use client"

import { useEffect, useState } from "react"
import { useTr } from "@/lib/i18n"
import { COLLECTIONS, type Collection } from "@/lib/scripture/catalog"
import { scriptureService } from "@/lib/services/scripture-service"
import BookCard from "./BookCard"

export type ScriptureEntry = { slug: string; title: string; titleSa: string; collection: Collection; about: string }

/** Every scripture the site knows, in the look of the books and after them in one grid. Only those whose text is loaded can be asked. */
export function ScriptureCards({ scriptures }: { scriptures: ScriptureEntry[] }) {
  const tr = useTr()
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    let on = true
    scriptureService.works().then((found) => on && setReady(new Set(found.map((w) => w.slug))), () => {})
    return () => {
      on = false
    }
  }, [])
  return scriptures.map((s) => (
    <li key={s.slug}>
      <BookCard image={`/books/scripture-books/${s.slug}.webp`} title={s.title} author={s.titleSa} description={s.about || tr(COLLECTIONS[s.collection])} chatHref={ready.has(s.slug) ? `/education/chat?scripture=${s.slug}` : undefined} />
    </li>
  ))
}
