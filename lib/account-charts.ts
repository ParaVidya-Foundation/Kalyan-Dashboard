import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { create } from "zustand"
import { useAuth } from "@/components/auth/auth-provider"
import type { AccountChart } from "@/lib/account/details"
import { astroAPI } from "@/lib/api"
import { useKundliStore } from "@/lib/store"

type State = { userId: string | null; charts: AccountChart[]; set: (userId: string | null, charts: AccountChart[]) => void }
const useAccountChartsStore = create<State>((set) => ({ userId: null, charts: [], set: (userId, charts) => set({ userId, charts }) }))

/** Charts saved to the signed-in user's account. Held in memory only, and only for that user. */
export const useAccountCharts = (): AccountChart[] => useAccountChartList().charts

/** The same charts, with whether they are loading or couldn't be loaded. */
export function useAccountChartList(): { charts: AccountChart[]; status: "guest" | "loading" | "ready" | "failed"; retry: () => void } {
  const auth = useAuth()
  const userId = auth.user?.id ?? null
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState(false)
  const state = useAccountChartsStore()
  const { set } = state
  useEffect(() => {
    if (!userId) return
    const ctrl = new AbortController()
    fetch("/api/account/charts", { cache: "no-store", signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error("Saved charts are unavailable")
        return r.json()
      })
      .then((body: { charts: AccountChart[] }) => {
        set(userId, body.charts)
        setFailed(false)
      })
      // Offline: this browser's own list still shows.
      .catch(() => !ctrl.signal.aborted && setFailed(true))
    return () => ctrl.abort()
  }, [userId, set, attempt])
  const loaded = !!userId && state.userId === userId
  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((n) => n + 1)
  }, [])
  const status = auth.status === "guest" ? "guest" : loaded ? "ready" : failed ? "failed" : "loading"
  return { charts: loaded ? state.charts : [], status, retry }
}

/** Drop a chart that was just deleted from the account, without asking the server for the list again. */
export function forgetAccountChart(id: string) {
  const { userId, charts, set } = useAccountChartsStore.getState()
  set(userId, charts.filter((c) => c.id !== id))
}

/** Recalculate an account chart with the engine and open it on the dashboard. */
export function useOpenAccountChart() {
  const router = useRouter()
  const { user } = useAuth()
  const open = useKundliStore((s) => s.openAccountChart)
  return useCallback(
    async (item: AccountChart) => {
      if (!user) return
      open(await astroAPI.generateChart(item.input, item.options), user.id)
      router.push("/dashboard")
    },
    [open, router, user],
  )
}
