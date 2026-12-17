"use client"

import Link from "next/link"
import { useLibrary } from "./library-context"
import { EntryArticle } from "./entry-article"

/** Reads the entry from the library context, so published edits show once they load. */
export function EntryPage({ slug }: { slug: string }) {
  const entry = useLibrary().bySlug.get(slug)
  if (!entry) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-2xl font-semibold text-stone-900">No entry here</h1>
        <p className="mt-2 text-stone-600">This term isn't in the library yet, or its address has changed.</p>
        <Link href="/education/library" className="mt-6 inline-flex h-10 items-center rounded-xl bg-stone-900 px-4 text-sm font-medium text-white">Search the library</Link>
      </div>
    )
  }
  return <EntryArticle entry={entry} />
}
