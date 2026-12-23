import { useEffect, useSyncExternalStore } from "react"
import { create } from "zustand"
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware"
import type { BirthChart, BirthInput, ChartOptions } from "./astro/types"
import { forgetAccountMatch } from "./match-store"

export interface SavedChart {
  id: string
  chart: BirthChart
  savedAt: string
  tags: string[]
  /** Set on charts opened from an account: they leave this browser when that user signs out. */
  accountId?: string
  /** Made by this user and still to be saved to their account (lib/kundli-sync.ts). */
  waiting?: string
}

interface KundliStore {
  currentKundli: BirthChart | null
  /** Saved charts (KundliCloud), newest first. Stored in this browser only. */
  savedCharts: SavedChart[]
  isLoading: boolean
  error: string | null

  setCurrentKundli: (kundli: BirthChart) => void
  clearCurrentKundli: () => void
  saveChart: (chart: BirthChart, tags?: string[]) => string
  /** Open a chart that is stored in an account (it is kept here only while that user is signed in). */
  openAccountChart: (chart: BirthChart, accountId: string) => void
  /** Remove charts that came from an account, except those of `keepAccountId`. */
  forgetAccountCharts: (keepAccountId: string | null) => void
  removeChart: (id: string) => void
  mark: (id: string, change: Pick<SavedChart, "accountId" | "waiting">) => void
  /** Remove these copies, and close the current chart if it is one of them. */
  dropCopies: (which: (c: SavedChart) => boolean) => void
  updateChartTags: (id: string, tags: string[]) => void
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  clearError: () => void
}

const MAX_SAVED = 30
const STORAGE_KEY = "kalyan-kundli"

/**
 * Shape written to localStorage: the current chart is stored once, by id.
 * (Older versions also stored a placeholder `currentUser`; identity now comes from the server
 * session, so that field is ignored when reading and no longer written.)
 */
interface PersistedState {
  currentId: string | null
  savedCharts: SavedChart[]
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

export function chartKey(c: BirthChart): string {
  return birthKey(c.input, c.meta)
}

/** Same person, moment, place and settings → same key. */
export function birthKey(i: BirthInput, o: ChartOptions = {}): string {
  return [i.name.trim().toLowerCase(), i.date, i.time, i.place.latitude.toFixed(3), i.place.longitude.toFixed(3), o.ayanamsa ?? "lahiri", o.nodeType ?? "mean", o.dashaYear ?? "julian"].join("|")
}

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export const useKundliStore = create<KundliStore>()(
  persist(
    (set, get) => ({
      currentKundli: null,
      savedCharts: [],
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
        set({ savedCharts: [{ id, chart, savedAt: new Date().toISOString(), tags }, ...get().savedCharts].filter((c, i) => i < MAX_SAVED || c.waiting) })
        return id
      },
      openAccountChart: (chart, accountId) => {
        const known = get().savedCharts.some((s) => chartKey(s.chart) === chartKey(chart))
        get().setCurrentKundli(chart)
        if (!known) set({ savedCharts: get().savedCharts.map((s) => (s.chart === chart ? { ...s, accountId } : s)) })
      },
      forgetAccountCharts: (keep) => {
        get().dropCopies((s) => !!s.accountId && s.accountId !== keep && !s.waiting)
      },
      dropCopies: (which) => {
        const gone = get().savedCharts.filter(which)
        if (!gone.length) return
        const current = get().currentKundli
        set({
          savedCharts: get().savedCharts.filter((s) => !gone.includes(s)),
          currentKundli: current && gone.some((s) => chartKey(s.chart) === chartKey(current)) ? null : current,
        })
      },
      mark: (id, change) => set({ savedCharts: get().savedCharts.map((s) => (s.id === id ? { ...s, ...change } : s)) }),
      removeChart: (id) => set({ savedCharts: get().savedCharts.filter((s) => s.id !== id) }),
      updateChartTags: (id, tags) => set({ savedCharts: get().savedCharts.map((s) => (s.id === id ? { ...s, tags } : s)) }),
      setLoading: (loading) => set({ isLoading: loading }),
      setError: (error) => set({ error }),
      clearError: () => set({ error: null }),
    }),
    {
      name: STORAGE_KEY,
      version: 2,
      storage: createJSONStorage<PersistedState>(() => safeLocalStorage),
      partialize: (s): PersistedState => {
        const key = s.currentKundli ? chartKey(s.currentKundli) : null
        const current = key ? s.savedCharts.find((c) => chartKey(c.chart) === key) : undefined
        return { currentId: current?.id ?? null, savedCharts: s.savedCharts }
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedState>
        const savedCharts = Array.isArray(p.savedCharts) ? p.savedCharts : []
        return {
          ...current,
          savedCharts,
          currentKundli: savedCharts.find((c) => c.id === p.currentId)?.chart ?? null,
        }
      },
      migrate: (persisted, version): PersistedState => {
        if (version === 1) {
          // v1 stored the current chart separately as well as in savedCharts.
          const v1 = persisted as { currentKundli?: BirthChart | null; savedCharts?: SavedChart[] }
          const savedCharts = v1.savedCharts ?? []
          const key = v1.currentKundli ? chartKey(v1.currentKundli) : null
          return { currentId: savedCharts.find((c) => key && chartKey(c.chart) === key)?.id ?? null, savedCharts }
        }
        // Anything older came from the mock engine and has a different chart shape.
        return { currentId: null, savedCharts: [] }
      },
      skipHydration: true,
    },
  ),
)

/** After a chart is changed or deleted in the account, drop the copy of it opened in this browser. */
export function dropAccountCopy(input: BirthInput, options?: ChartOptions) {
  const { savedCharts, removeChart, currentKundli, clearCurrentKundli } = useKundliStore.getState()
  const key = birthKey(input, options)
  const copy = savedCharts.find((s) => s.accountId && chartKey(s.chart) === key)
  if (!copy) return
  if (currentKundli && chartKey(currentKundli) === key) clearCurrentKundli()
  removeChart(copy.id)
}

/** Is any kundli still to be saved to an account? Asked on every page, so it doesn't load the store. */
export const hasWaitingKundlis = () => (useKundliStore.persist?.hasHydrated?.() ? useKundliStore.getState().savedCharts.some((c) => c.waiting) : !!safeLocalStorage.getItem(STORAGE_KEY)?.toString().includes('"waiting"'))

/** After birth data was deleted from the account: nothing of it stays here, and nothing is sent again. */
export async function withdrawAccountCharts() {
  if (!useKundliStore.persist.hasHydrated()) await useKundliStore.persist.rehydrate()
  for (const c of useKundliStore.getState().savedCharts) if (c.waiting) useKundliStore.getState().mark(c.id, { waiting: undefined })
  await forgetAccountCharts(null)
}

/** Remove an account's charts from this browser, loading the store only if it holds any. */
export async function forgetAccountCharts(keepAccountId: string | null) {
  await forgetAccountMatch(keepAccountId)
  if (!safeLocalStorage.getItem(STORAGE_KEY)?.toString().includes('"accountId"')) return
  if (!useKundliStore.persist.hasHydrated()) await useKundliStore.persist.rehydrate()
  useKundliStore.getState().forgetAccountCharts(keepAccountId)
}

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
