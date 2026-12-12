import { useCallback, useEffect } from "react"
import { useRouter } from "next/navigation"
import { create } from "zustand"
import { useAuth } from "@/components/auth/auth-provider"
import type { AccountChart } from "@/lib/account/details"
import { astroAPI } from "@/lib/api"
import { useKundliStore } from "@/lib/store"

type State = { userId: string | null; charts: AccountChart[]; set: (userId: string | null, charts: AccountChart[]) => void }
const useAccountChartsStore = create<State>((set) => ({ userId: null, charts: [], set: (userId, charts) => set({ userId, charts }) }))

/** Charts saved to the signed-in user's account. Held in memory only, and only for that user. */
export function useAccountCharts(): AccountChart[] {
  const userId = useAuth().user?.id ?? null
  const state = useAccountChartsStore()
  const { set } = state
  useEffect(() => {
    if (!userId) return
    const ctrl = new AbortController()
    fetch("/api/account/charts", { cache: "no-store", signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { charts: AccountChart[] } | null) => body && set(userId, body.charts))
      .catch(() => {
        /* offline or left the page: this browser's own list still shows */
      })
    return () => ctrl.abort()
  }, [userId, set])
  return userId && state.userId === userId ? state.charts : []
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
