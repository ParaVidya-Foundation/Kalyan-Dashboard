"use server"

import { asUser, ResearchError } from "@/lib/server/research/db"
import { CHANGES, type ChangeInput, type ChangeName, type ChangeResult } from "./types"

/**
 * Every change on the research pages. Next.js refuses requests from other sites; the input is
 * checked here; the database function checks the person, the paper and its status.
 */
export async function change<N extends ChangeName>(name: N, input: ChangeInput<N>): Promise<ChangeResult> {
  if (!Object.hasOwn(CHANGES, name)) return { ok: false, message: "Unknown action." }
  const { fn, input: schema } = CHANGES[name]
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." }
  try {
    const data = await asUser(fn, parsed.data)
    return { ok: true, data: data ?? null }
  } catch (error) {
    if (error instanceof ResearchError) return { ok: false, message: error.message, needs: error.needs }
    console.error("[research]", name, error)
    return { ok: false, message: "Something went wrong. Please try again." }
  }
}
