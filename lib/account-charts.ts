import { useCallback, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth/auth-provider"
import type { AccountChart } from "@/lib/account/details"
import { astroAPI } from "@/lib/api"
import { loadAccountCharts, useAccountChartsStore } from "@/lib/kundli-sync"
import { birthKey, chartKey, useKundliStore, useStoreHydrated } from "@/lib/store"

/** Charts saved to the signed-in user's account. Held in memory only, and only for that user. */
export const useAccountCharts = (): AccountChart[] => useAccountChartList().charts

const NONE: AccountChart[] = []
/** The same charts, with whether they are loading or couldn't be loaded. Read again when the tab comes back into view. */
export function useAccountChartList(): { charts: AccountChart[]; status: "guest" | "loading" | "ready" | "failed"; retry: () => void } {
  const auth = useAuth()
  const userId = auth.user?.id ?? null
  const hydrated = useStoreHydrated()
  const state = useAccountChartsStore()
  useEffect(() => {
    if (!userId || !hydrated) return
    void loadAccountCharts(userId)
    const back = () => document.visibilityState === "visible" && void loadAccountCharts(userId)
    document.addEventListener("visibilitychange", back)
    return () => document.removeEventListener("visibilitychange", back)
  }, [userId, hydrated])
  const loaded = !!userId && state.userId === userId
  const retry = useCallback(() => {
    if (userId) void loadAccountCharts(userId, true)
  }, [userId])
  const status = auth.status === "guest" ? "guest" : loaded ? "ready" : state.failed ? "failed" : "loading"
  return { charts: loaded ? state.charts : NONE, status, retry }
}

/** Open an account chart on the dashboard: this browser's copy at once, or calculated again by the engine. */
export function useOpenAccountChart() {
  const router = useRouter()
  const { user } = useAuth()
  const open = useKundliStore((s) => s.openAccountChart)
  return useCallback(
    async (item: AccountChart) => {
      if (!user) return
      const key = birthKey(item.input, item.options)
      const here = useKundliStore.getState().savedCharts.find((s) => chartKey(s.chart) === key)
      open(here?.chart ?? (await astroAPI.generateChart(item.input, item.options)), user.id)
      router.push("/dashboard")
    },
    [open, router, user],
  )
}
