import { create } from "zustand"
import type { AssistantAnswer } from "./astro/assistant"
import type { BirthChart } from "./astro/types"

export type Message =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "assistant"; answer: AssistantAnswer }
  | { id: string; role: "chart"; chart: BirthChart; division: number }

type Focus = { chart: BirthChart; division: number }

interface AssistantStore {
  messages: Message[]
  /** The chart questions are read from, once one has been shown in the chat. */
  focus: Focus | null
  /** Desktop side panel. */
  open: boolean
  /** Bottom sheet below the lg breakpoint. */
  sheet: boolean
  push: (m: Message) => void
  reset: () => void
  setOpen: (open: boolean) => void
  setSheet: (sheet: boolean) => void
  /** Put a chart in the chat. Charts shown back to back replace each other until something is asked. */
  showChart: (chart: BirthChart, division: number) => void
  /** Show a chart and bring the chat into view (the user clicked the chart). */
  askAbout: (chart: BirthChart, division: number) => void
}

export const newMessageId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** Conversation and panel state, kept in memory across page navigations (not persisted). */
export const useAssistantStore = create<AssistantStore>((set, get) => ({
  messages: [],
  focus: null,
  open: true,
  sheet: false,
  push: (m) => set((s) => ({ messages: [...s.messages, m] })),
  reset: () => set({ messages: [], focus: null }),
  setOpen: (open) => set({ open }),
  setSheet: (sheet) => set({ sheet }),
  showChart: (chart, division) =>
    set((s) => {
      if (s.focus?.chart === chart && s.focus.division === division) return s
      const last = s.messages[s.messages.length - 1]
      const before = last?.role === "chart" ? s.messages.slice(0, -1) : s.messages
      return { focus: { chart, division }, messages: [...before, { id: newMessageId(), role: "chart", chart, division }] }
    }),
  askAbout: (chart, division) => {
    get().showChart(chart, division)
    set(window.matchMedia("(min-width: 1024px)").matches ? { open: true } : { sheet: true })
  },
}))
