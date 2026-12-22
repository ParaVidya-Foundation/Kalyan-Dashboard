import type { Article } from "./types"

/**
 * A copy of unsaved text on this device, so that a lost connection, a closed tab or a crash costs nothing. It is
 * written while there is something the database doesn't have yet and removed once it does. The account is part of the name:
 * somebody else signing in here is never offered it.
 */
export type Copy = { at: number; version: number; article: Article }
const PREFIX = "kalyan-blog:"
const KEEP_MS = 30 * 86_400_000
const nameOf = (user: string, id: string | null) => `${PREFIX}${user}:${id ?? "new"}`

export function keepCopy(user: string, id: string | null, copy: Copy): boolean {
  try {
    localStorage.setItem(nameOf(user, id), JSON.stringify(copy))
    return true
  } catch {
    return false
  }
}
export function dropCopy(user: string, id: string | null) {
  try {
    localStorage.removeItem(nameOf(user, id))
  } catch {}
}
export function readCopy(user: string, id: string | null, now = Date.now()): Copy | null {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX) && !(now - (JSON.parse(localStorage.getItem(key) ?? "{}") as Copy).at < KEEP_MS)) localStorage.removeItem(key)
    }
    const copy = JSON.parse(localStorage.getItem(nameOf(user, id)) ?? "null") as Copy | null
    return copy?.article?.content?.type === "doc" ? copy : null
  } catch {
    return null
  }
}
