"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BookOpen } from "lucide-react"
import type { Subject } from "@/lib/books/subjects"
import { useTr } from "@/lib/i18n"
import { booksService } from "@/lib/services/books-service"

/**
 * A link from any module to the books on its subject, with a first question filled in. It shows only
 * when the library has a book on that subject that everyone may use, so it never leads to a dead end.
 */
export function AskBooks({ subject, question = "", className = "" }: { subject: Subject; question?: string; className?: string }) {
  const tr = useTr()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let on = true
    booksService.list().then((books) => on && setReady(books.some((b) => b.subjects.includes(subject))), () => {})
    return () => {
      on = false
    }
  }, [subject])
  if (!ready) return null
  return (
    <aside className={`no-print mx-auto w-full max-w-[80rem] pb-10 ${className}`}>
      <Link
        href={`/education/chat?${new URLSearchParams({ subject, ...(question && { q: tr(question) }) })}`}
        className="flex min-h-11 items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 font-medium text-stone-900 hover:bg-amber-100"
      >
        <BookOpen aria-hidden className="size-5 shrink-0 text-amber-800" />
        {tr("Ask the books about this, with the page of every source")}
      </Link>
    </aside>
  )
}
