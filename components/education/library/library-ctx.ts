"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import type { Library } from "@/lib/library"
import { loadEntryTexts, type EntryText, type EntryTexts } from "@/lib/library/i18n"
import { useLocale } from "@/lib/i18n"

/**
 * Set by LibraryProvider on the library's own pages. Elsewhere (dashboard, match report) it is
 * null and `Term` loads the library on first use, so those pages don't carry its text up front.
 */
export const LibraryContext = createContext<Library | null>(null)

let loaded: Library | null = null
let loading: Promise<Library> | null = null
export const loadLibrary = () => (loading ??= import("@/lib/library").then((m) => (loaded = m.LIBRARY)))

/** The library if it is available, and a function that starts loading it. */
export function useLazyLibrary(): [Library | null, () => void] {
  const ctx = useContext(LibraryContext)
  const [lib, setLib] = useState<Library | null>(loaded)
  const ensure = useCallback(() => {
    if (!ctx && !lib) void loadLibrary().then(setLib)
  }, [ctx, lib])
  return [ctx ?? lib, ensure]
}

/** Translated entry text for the reader's language (null in English or while it loads). */
export function useEntryTexts(): EntryTexts | null {
  const locale = useLocale()
  const [texts, setTexts] = useState<{ locale: string; texts: EntryTexts } | null>(null)
  useEffect(() => {
    let live = true
    void loadEntryTexts(locale)?.then((t) => live && setTexts({ locale, texts: t }))
    return () => {
      live = false
    }
  }, [locale])
  return texts && texts.locale === locale ? texts.texts : null
}

/** One entry's text in the reader's language, field by field, falling back to English. */
export function useEntryText(entry: { slug: string; term: string; english?: string; short: string } | undefined): Required<EntryText> & { translated: boolean } {
  const t = useEntryTexts()?.[entry?.slug ?? ""]
  return {
    term: t?.term ?? entry?.term ?? "",
    english: t?.english ?? entry?.english ?? "",
    short: t?.short ?? entry?.short ?? "",
    translated: !!t?.short,
  }
}
