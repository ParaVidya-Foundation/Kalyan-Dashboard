import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { MatchResponse } from "./api"

interface MatchStore {
  result: MatchResponse | null
  /** Set when the report used charts held only in this account: it goes when that user signs out. */
  accountId: string | null
  setResult: (r: MatchResponse, accountId?: string | null) => void
}

/** Last match report, kept for the browser session only. */
export const useMatchStore = create<MatchStore>()(
  persist(
    (set) => ({
      result: null,
      accountId: null,
      setResult: (result, accountId = null) => set({ result, accountId }),
    }),
    { name: "kalyan-match", storage: createJSONStorage(() => sessionStorage), skipHydration: true },
  ),
)

/** Forget a report made from another account's charts. */
export async function forgetAccountMatch(keepAccountId: string | null) {
  if (!useMatchStore.persist?.hasHydrated()) await useMatchStore.persist?.rehydrate()
  const { accountId } = useMatchStore.getState()
  if (accountId && accountId !== keepAccountId) useMatchStore.setState({ result: null, accountId: null })
}
