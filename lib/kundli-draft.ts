import type { GenerateRequest } from "./astro/schema"

/**
 * A Kundli request waiting for its owner to confirm a new account. The link in that email opens a
 * new tab, so the request is kept in this browser until then: for as long as the link works, and
 * read only once.
 */
const KEY = "kalyan-kundli-draft"
const MAX_AGE = 60 * 60 * 1000

/** The page the confirmation email leads to: the form, which then continues by itself. */
export const RESUME_PATH = "/?continue=kundli"
export const isResumeUrl = (search: string) => new URLSearchParams(search).get("continue") === "kundli"

export function keepDraft(request: GenerateRequest, now = Date.now()) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ request, at: now }))
  } catch {
    /* Storage is off or full: the details are still in the open form. */
  }
}

export function dropDraft() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* storage unavailable */
  }
}

/** The waiting request, removed as it is read. Null when there is none, or it is old or damaged. The check is loaded only when there is one. */
export async function takeDraft(now = Date.now()): Promise<GenerateRequest | null> {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { request?: unknown; at?: number } | null
    dropDraft()
    if (!saved || typeof saved.at !== "number" || now - saved.at > MAX_AGE || saved.at > now) return null
    const { generateRequestSchema } = await import("./astro/schema")
    return generateRequestSchema.safeParse(saved.request).data ?? null
  } catch {
    dropDraft()
    return null
  }
}
