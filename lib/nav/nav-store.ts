import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import { moduleByHref } from "./modules"

/** Sidebar choices and search history. Kept in this browser only; nothing is sent to the server. */
type NavState = {
  /** null until the visitor chooses: the sidebar then picks by screen width. */
  collapsed: boolean | null
  openSections: Record<string, boolean>
  recent: string[]
  visits: Record<string, number>
  setCollapsed: (v: boolean) => void
  setSection: (id: string, open: boolean) => void
  addRecent: (href: string) => void
  clearRecent: () => void
  addVisit: (href: string) => void
}

const MAX_RECENT = 5
const OLD_COLLAPSE_KEY = "kalyan-sidebar-collapsed"

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

/** Saved data can be old or hand-edited: keep only what still makes sense. */
export function cleanSaved(saved: unknown): Pick<NavState, "collapsed" | "openSections" | "recent" | "visits"> {
  const s = isRecord(saved) ? saved : {}
  return {
    collapsed: typeof s.collapsed === "boolean" ? s.collapsed : null,
    openSections: Object.fromEntries(Object.entries(isRecord(s.openSections) ? s.openSections : {}).filter((e): e is [string, boolean] => typeof e[1] === "boolean")),
    recent: (Array.isArray(s.recent) ? s.recent : []).filter((h): h is string => typeof h === "string" && !!moduleByHref(h)).slice(0, MAX_RECENT),
    visits: Object.fromEntries(
      Object.entries(isRecord(s.visits) ? s.visits : {}).filter((e): e is [string, number] => !!moduleByHref(e[0]) && typeof e[1] === "number" && e[1] > 0 && Number.isFinite(e[1])),
    ),
  }
}

export const useNavStore = create<NavState>()(
  persist(
    (set) => ({
      collapsed: null,
      openSections: {},
      recent: [],
      visits: {},
      setCollapsed: (collapsed) => set({ collapsed }),
      setSection: (id, open) => set((s) => ({ openSections: { ...s.openSections, [id]: open } })),
      addRecent: (href) => set((s) => ({ recent: [href, ...s.recent.filter((h) => h !== href)].slice(0, MAX_RECENT) })),
      clearRecent: () => set({ recent: [] }),
      addVisit: (href) => set((s) => ({ visits: { ...s.visits, [href]: (s.visits[href] ?? 0) + 1 } })),
    }),
    {
      name: "kalyan-nav",
      storage: createJSONStorage(() => localStorage),
      // Read after hydration, so the first client render matches the server's.
      skipHydration: true,
      partialize: ({ collapsed, openSections, recent, visits }) => ({ collapsed, openSections, recent, visits }),
      merge: (saved, current) => {
        const clean = cleanSaved(saved)
        if (clean.collapsed === null) {
          // Carry over the choice saved by the previous sidebar.
          const old = localStorage.getItem(OLD_COLLAPSE_KEY)
          if (old !== null) clean.collapsed = old === "true"
        }
        return { ...current, ...clean }
      },
    },
  ),
)

/** Most-opened modules, best first. */
export function frequentModules(visits: Record<string, number>, limit = 5): string[] {
  return Object.entries(visits)
    .filter(([, n]) => n >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([href]) => href)
}
