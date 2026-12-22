import type { SavedReport } from "@/lib/server/numerology"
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
export const deleteSaved = (id: string) => call<{ ok: true }>(one(id), "DELETE")
/** The signed-in person's own birth date and name, as saved with their account. */
export async function ownBirth(): Promise<{ date: string; name: string } | null> {
  const { charts } = await call<{ charts: { isSelf: boolean; input: { date: string; name: string } }[] }>("/api/account/charts")
  const own = charts.find((c) => c.isSelf)?.input
  return own ? { date: own.date, name: own.name } : null
}
