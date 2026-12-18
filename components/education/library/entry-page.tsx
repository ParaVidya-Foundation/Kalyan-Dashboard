"use client"

import type { Entry } from "@/lib/library"
import { EntryArticle } from "./entry-article"
import { useLibrary } from "./library-context"

/** `entry` is what the server published; a newer edit shows once the library context has it. */
export function EntryPage({ entry }: { entry: Entry }) {
  return <EntryArticle entry={useLibrary().bySlug.get(entry.slug) ?? entry} />
}
