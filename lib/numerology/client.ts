import type { SavedReport } from "@/lib/server/numerology"
import type { Report } from "./report"
import type { Content } from "./types"

/** The browser's calls. A failed call throws an Error whose message can be shown. */
async function call<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) }).catch(() => null)
  if (!r) throw new Error("Couldn't reach the server. Check your connection and try again.")
  const data = await r.json().catch(() => null)
  if (!r.ok || !data) throw new Error(data?.error ?? "Something went wrong. Please try again.")
  return data as T
}
const one = (id: string) => `/api/numerology/reports/${encodeURIComponent(id)}`

export type { SavedReport }
export const loadContent = () => call<Content>("/api/numerology/content")
export const loadSaved = () => call<{ reports: SavedReport[] }>("/api/numerology/reports").then((r) => r.reports)
export const openSaved = (id: string) => call<{ saved: SavedReport; report: Report }>(one(id))
export const saveReport = (input: { date: string; method: string; label: string }) => call<{ saved: SavedReport }>("/api/numerology/reports", "POST", input).then((r) => r.saved)
export const deleteSaved = (id: string) => call<{ ok: true }>(one(id), "DELETE")
export const shareSaved = (id: string, share: boolean, withDate = false) => call<{ saved: SavedReport }>(one(id), "PATCH", { share, withDate }).then((r) => r.saved)
/** The person's own saved birth date, read only when they ask for it. */
export async function ownBirthDate(): Promise<string | null> {
  const { charts } = await call<{ charts: { isSelf: boolean; input: { date: string } }[] }>("/api/account/charts")
  return charts.find((c) => c.isSelf)?.input.date ?? null
}
