"use client"

import { useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { buildLibrary, ENTRIES, LIBRARY, mergeOverrides, parseEntries, type Entry } from "@/lib/library"
import { useLibraryStore } from "@/lib/library/store"
import { LibraryContext } from "./library-ctx"

/** The library as readers see it: the repository's entries, then published edits once they load. For the library's own pages. */
export const useLibrary = () => useContext(LibraryContext) ?? LIBRARY

let overridesPromise: Promise<{ entry: Entry; hidden: boolean }[]> | null = null

function loadOverrides() {
  overridesPromise ??= fetch("/api/library")
    .then((r) => (r.ok ? r.json() : { overrides: [] }))
    .then((body: { overrides?: { entry: unknown; hidden?: boolean }[] }) =>
      (body.overrides ?? []).flatMap((o) => parseEntries([o.entry]).map((entry) => ({ entry, hidden: !!o.hidden }))),
    )
    .catch(() => [])
  return overridesPromise
}

export function LibraryProvider({ children }: { children: ReactNode }) {
  const [overrides, setOverrides] = useState<{ entry: Entry; hidden: boolean }[]>([])
  useEffect(() => {
    void useLibraryStore.persist.rehydrate()
    let live = true
    void loadOverrides().then((o) => live && setOverrides(o))
    return () => {
      live = false
    }
  }, [])
  const lib = useMemo(() => (overrides.length ? buildLibrary(mergeOverrides(ENTRIES, overrides)) : LIBRARY), [overrides])
  return <LibraryContext.Provider value={lib}>{children}</LibraryContext.Provider>
}
