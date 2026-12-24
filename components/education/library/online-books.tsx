"use client"

import Link from "next/link"
import { BookOpen, MessageCircle } from "lucide-react"
import { useEffect, useState } from "react"
import { useTr } from "@/lib/i18n"
import { scriptureService, type OnlineBook } from "@/lib/services/scripture-service"

/** Books whose text comes from an online source. A click anywhere on a card opens the chat with that book. Shows only what is loaded, and nothing at all when that is none. */
export function OnlineBooks({ searchQuery }: { searchQuery: string }) {
  const tr = useTr()
  const [books, setBooks] = useState<OnlineBook[]>([])
  useEffect(() => {
    let on = true
    scriptureService.works().then((found) => on && setBooks(found), () => {})
    return () => {
      on = false
    }
  }, [])
  const query = searchQuery.trim().toLowerCase()
  const shown = books.filter((b) => `${b.title} ${b.titleSa ?? ""}`.toLowerCase().includes(query))
  if (!shown.length) return null
  const link = "inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
  return (
    <section aria-labelledby="online-books" className="mx-auto max-w-7xl px-4 pt-10">
      <h2 id="online-books" className="text-2xl font-bold text-gray-900">{tr("Books from online sources")}</h2>
      <p className="mt-1 text-sm text-gray-600">{tr("Click a book to start chatting. Answers show the exact verses.")}</p>
      <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((b) => (
          <li key={b.slug} className="relative flex flex-col rounded-2xl border border-gray-200 bg-white p-6 transition-shadow hover:shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900">{b.title}</h3>
            {b.titleSa && <p lang="sa" className="text-gray-600">{b.titleSa}</p>}
            <p className="mb-5 mt-2 text-sm text-gray-600">{tr("{chapters} chapters, {verses} verses, {editions} editions", { chapters: b.chapters, verses: b.verses, editions: b.editions })}</p>
            <div className="mt-auto flex flex-wrap gap-3">
              <Link href={`/scripture?work=${b.slug}`} aria-label={tr("Chat with {title}", { title: b.title })} className={`${link} bg-blue-600 text-white after:absolute after:inset-0 after:rounded-2xl hover:bg-blue-700`}><MessageCircle aria-hidden className="size-4" />{tr("Start chatting")}</Link>
              <Link href={`/scripture/${b.slug}/1`} className={`${link} relative z-10 border border-gray-300 text-gray-800 hover:bg-gray-50`}><BookOpen aria-hidden className="size-4" />{tr("Read")}</Link>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
