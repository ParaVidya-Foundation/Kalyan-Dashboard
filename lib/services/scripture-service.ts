/** Scripture AI in the browser. POST /api/scripture/chat answers with one JSON object per line. */
import type { Attribution, ConversationSummary, SavedAnswer, ScriptureEvent, ScriptureMessage, ScriptureRequest } from "../scripture/types"
import { ApiError, request } from "./http"

export type Commentary = { address: string; page: string | null; text: string; from: Attribution }

export type OnlineBook = { slug: string; title: string; titleSa: string | null; chapters: number; verses: number; editions: number }

export const scriptureService = {
  async ask(question: ScriptureRequest, onEvent: (event: ScriptureEvent) => void, signal: AbortSignal): Promise<void> {
    const response = await fetch("/api/scripture/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(question), signal })
    if (!response.ok || !response.body) {
      const data = (await response.json().catch(() => ({}))) as { error?: string }
      throw new ApiError(data.error ?? "The scripture chat is unavailable right now. Please try again.", response.status)
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let waiting = ""
    let finished = false
    for (;;) {
      const { value, done } = await reader.read()
      const lines = (waiting + (value ?? "")).split("\n")
      waiting = done ? "" : lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        const event = JSON.parse(line) as ScriptureEvent
        if (event.type === "error") throw new ApiError(event.message, event.status)
        finished ||= event.type === "answer"
        onEvent(event)
      }
      if (done) break
    }
    if (!finished) throw new ApiError("The answer stopped halfway. Please try again.", 502)
  },
  works: () => request<{ works: OnlineBook[] }>("/api/scripture/works").then((r) => r.works),
  list: (signal?: AbortSignal) => request<{ recent: ConversationSummary[]; saved: SavedAnswer[] }>("/api/scripture/conversations", { signal }),
  conversation: (id: string, signal?: AbortSignal) => request<{ messages: ScriptureMessage[] }>(`/api/scripture/conversations/${id}`, { signal }),
  remove: (id: string) => request<{ deleted: boolean }>(`/api/scripture/conversations/${id}`, { method: "DELETE" }),
  keep: (id: number, keep: boolean) => request<{ saved: boolean }>("/api/scripture/saved", { method: "POST", body: JSON.stringify({ id, keep }) }),
  commentaries: (work: string, verse: string, signal?: AbortSignal) => request<{ commentaries: Commentary[] }>(`/api/scripture/verse?${new URLSearchParams({ work, verse })}`, { signal }).then((r) => r.commentaries),
}
