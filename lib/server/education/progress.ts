import "server-only"
import { cache } from "react"
import { progressOf, type Progress, type Saved } from "@/lib/education/course"
import { asUser, ResearchError } from "../research/db"

/** The signed-in person's progress. Null when it can't be read: for guests, and while the database isn't ready. */
export const loadProgress = cache(async (): Promise<(Progress & { attempts: Saved["attempts"] }) | null> => {
  try {
    const saved = await asUser<Saved & { today: string }>("education_progress")
    return { ...progressOf(saved, saved.today), attempts: saved.attempts }
  } catch (error) {
    if (error instanceof ResearchError && [401, 403, 503].includes(error.status)) return null
    throw error
  }
})
