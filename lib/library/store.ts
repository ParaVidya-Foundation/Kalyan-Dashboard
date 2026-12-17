import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

/** Bookmarks and recently viewed entries. Kept in this browser only; nothing is sent to the server. */
type LibraryState = {
  bookmarks: string[]
  recent: string[]
  toggleBookmark: (slug: string) => void
  addRecent: (slug: string) => void
  clearRecent: () => void
}

export const MAX_RECENT = 12
const MAX_BOOKMARKS = 500
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Saved data can be old or hand-edited: keep only slug-shaped strings, without duplicates. */
export function cleanLibrarySaved(saved: unknown): Pick<LibraryState, "bookmarks" | "recent"> {
  const s = (typeof saved === "object" && saved !== null ? saved : {}) as Record<string, unknown>
  const slugs = (v: unknown, max: number) => [...new Set((Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && SLUG.test(x)))].slice(0, max)
  return { bookmarks: slugs(s.bookmarks, MAX_BOOKMARKS), recent: slugs(s.recent, MAX_RECENT) }
}

export const useLibraryStore = create<LibraryState>()(
  persist(
    (set) => ({
      bookmarks: [],
      recent: [],
      toggleBookmark: (slug) => set((s) => ({ bookmarks: s.bookmarks.includes(slug) ? s.bookmarks.filter((b) => b !== slug) : [slug, ...s.bookmarks].slice(0, MAX_BOOKMARKS) })),
      addRecent: (slug) => set((s) => ({ recent: [slug, ...s.recent.filter((r) => r !== slug)].slice(0, MAX_RECENT) })),
      clearRecent: () => set({ recent: [] }),
    }),
    {
      name: "kalyan-library",
      storage: createJSONStorage(() => localStorage),
      // Read after hydration, so the first client render matches the server's.
      skipHydration: true,
      partialize: ({ bookmarks, recent }) => ({ bookmarks, recent }),
      merge: (saved, current) => ({ ...current, ...cleanLibrarySaved(saved) }),
    },
  ),
)
