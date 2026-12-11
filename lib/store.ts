import { useEffect, useSyncExternalStore } from "react"
import { create } from "zustand"
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware"
import type { BirthChart } from "./astro/types"

interface User {
  id: string
  name: string
  email: string
  phone?: string
  bio?: string
  location?: string
  avatar?: string
}

export interface SavedChart {
  id: string
  chart: BirthChart
  savedAt: string
  tags: string[]
}

interface KundliStore {
  currentKundli: BirthChart | null
  /** Saved charts (KundliCloud), newest first. Stored in this browser only. */
  savedCharts: SavedChart[]
  currentUser: User | null
  isLoading: boolean
  error: string | null

  setCurrentKundli: (kundli: BirthChart) => void
  clearCurrentKundli: () => void
  saveChart: (chart: BirthChart, tags?: string[]) => string
  removeChart: (id: string) => void
  updateChartTags: (id: string, tags: string[]) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clearError: () => void
  updateUser: (userData: Partial<User>) => void
  setUser: (user: User) => void
}

const MAX_SAVED = 30
const STORAGE_KEY = "kalyan-kundli"
const GUEST: User = { id: "guest", name: "Guest", email: "" }

/** Shape written to localStorage: the current chart is stored once, by id. */
interface PersistedState {
  currentId: string | null
  savedCharts: SavedChart[]
  currentUser: User | null
}

/**
 * localStorage wrapper that never throws: when the quota is exceeded it drops the
 * oldest saved charts (keeping the current one) until the write fits.
 */
const safeLocalStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    let payload = value
    for (let attempt = 0; attempt < MAX_SAVED + 1; attempt++) {
      try {
        localStorage.setItem(name, payload)
        return
      } catch {
        const parsed = JSON.parse(payload) as { state: PersistedState; version?: number }
        const charts = parsed.state.savedCharts
        const dropIdx = charts.map((c) => c.id !== parsed.state.currentId).lastIndexOf(true)
        if (dropIdx < 0) return
        charts.splice(dropIdx, 1)
        payload = JSON.stringify(parsed)
      }
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name)
    } catch {
      /* storage unavailable */
    }
  },
}

function chartKey(c: BirthChart): string {
  const i = c.input
  return [i.name.trim().toLowerCase(), i.date, i.time, i.place.latitude.toFixed(3), i.place.longitude.toFixed(3), c.meta.ayanamsa, c.meta.nodeType, c.meta.dashaYear ?? "julian"].join("|")
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export const useKundliStore = create<KundliStore>()(
  persist(
    (set, get) => ({
      currentKundli: null,
      savedCharts: [],
      currentUser: GUEST,
      isLoading: false,
      error: null,

      setCurrentKundli: (kundli) => {
        set({ currentKundli: kundli })
        get().saveChart(kundli)
      },
      clearCurrentKundli: () => set({ currentKundli: null }),
      saveChart: (chart, tags = []) => {
        const key = chartKey(chart)
        const existing = get().savedCharts.find((s) => chartKey(s.chart) === key)
        if (existing) {
          set({
            savedCharts: [{ ...existing, chart, savedAt: new Date().toISOString() }, ...get().savedCharts.filter((s) => s.id !== existing.id)],
          })
          return existing.id
        }
        const id = newId()
        set({ savedCharts: [{ id, chart, savedAt: new Date().toISOString(), tags }, ...get().savedCharts].slice(0, MAX_SAVED) })
        return id
      },
      removeChart: (id) => set({ savedCharts: get().savedCharts.filter((s) => s.id !== id) }),
      updateChartTags: (id, tags) => set({ savedCharts: get().savedCharts.map((s) => (s.id === id ? { ...s, tags } : s)) }),
      setLoading: (loading) => set({ isLoading: loading }),
      setError: (error) => set({ error }),
      clearError: () => set({ error: null }),
      updateUser: (userData) =>
        set((state) => ({
          currentUser: state.currentUser ? { ...state.currentUser, ...userData } : null,
        })),
      setUser: (user) => set({ currentUser: user }),
    }),
    {
      name: STORAGE_KEY,
      version: 2,
      storage: createJSONStorage<PersistedState>(() => safeLocalStorage),
      partialize: (s): PersistedState => {
        const key = s.currentKundli ? chartKey(s.currentKundli) : null
        const current = key ? s.savedCharts.find((c) => chartKey(c.chart) === key) : undefined
        return { currentId: current?.id ?? null, savedCharts: s.savedCharts, currentUser: s.currentUser }
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedState>
        const savedCharts = Array.isArray(p.savedCharts) ? p.savedCharts : []
        return {
          ...current,
          savedCharts,
          currentUser: p.currentUser ?? current.currentUser,
          currentKundli: savedCharts.find((c) => c.id === p.currentId)?.chart ?? null,
        }
      },
      migrate: (persisted, version): PersistedState => {
        if (version === 1) {
          // v1 stored the current chart separately as well as in savedCharts.
          const v1 = persisted as { currentKundli?: BirthChart | null; savedCharts?: SavedChart[]; currentUser?: User | null }
          const savedCharts = v1.savedCharts ?? []
          const key = v1.currentKundli ? chartKey(v1.currentKundli) : null
          return { currentId: savedCharts.find((c) => key && chartKey(c.chart) === key)?.id ?? null, savedCharts, currentUser: v1.currentUser ?? GUEST }
        }
        // Anything older came from the mock engine and has a different chart shape.
        return { currentId: null, savedCharts: [], currentUser: GUEST }
      },
      skipHydration: true,
    },
  ),
)

const subscribeHydration = (onChange: () => void) => useKundliStore.persist.onFinishHydration(onChange)
const isHydrated = () => useKundliStore.persist?.hasHydrated?.() ?? false
const notHydratedOnServer = () => false

/**
 * Rehydrate persisted state once on the client; returns true when ready.
 * useSyncExternalStore reports false while React hydrates server HTML (matching what the
 * server rendered) and the real value afterwards, so a client-side navigation to a page
 * whose store is already hydrated renders its content immediately, with no spinner.
 */
export function useStoreHydrated(): boolean {
  const hydrated = useSyncExternalStore(subscribeHydration, isHydrated, notHydratedOnServer)
  useEffect(() => {
    if (!useKundliStore.persist.hasHydrated()) void useKundliStore.persist.rehydrate()
  }, [])
  return hydrated
}

/** Current chart plus hydration status, for pages that render chart data. */
export function useCurrentChart(): { chart: BirthChart | null; ready: boolean } {
  const ready = useStoreHydrated()
  const chart = useKundliStore((s) => s.currentKundli)
  return { chart: ready ? chart : null, ready }
}
