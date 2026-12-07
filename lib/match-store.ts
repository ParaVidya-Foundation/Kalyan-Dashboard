import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import type { MatchResponse } from "./api"

interface MatchStore {
  result: MatchResponse | null
  setResult: (r: MatchResponse) => void
}

/** Last match report, kept for the browser session only. */
export const useMatchStore = create<MatchStore>()(
  persist(
    (set) => ({
      result: null,
      setResult: (result) => set({ result }),
    }),
    { name: "kalyan-match", storage: createJSONStorage(() => sessionStorage), skipHydration: true },
  ),
)
