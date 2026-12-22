"use server"

import { computeBirthChart } from "@/lib/astro/chart"
import type { ChangeResult } from "@/lib/research/types"
import { listAccountCharts } from "@/lib/server/profile-data"
import { asUser, ResearchError } from "@/lib/server/research/db"
import { BODIES, birthSchema, CHANGES, type BirthInput, type ChangeInput, type ChangeName, type Kind, type ProfileAudience } from "./types"

async function run(name: string, work: () => Promise<unknown>): Promise<ChangeResult> {
  try {
    return { ok: true, data: (await work()) ?? null }
  } catch (error) {
    if (error instanceof ResearchError) return { ok: false, message: error.message, needs: error.needs }
    // The message only: the input can hold personal details.
    console.error("[connect]", name, error instanceof Error ? error.message : "failed")
    return { ok: false, message: "Something went wrong. Please try again." }
  }
}

/**
 * Every change on the Connect pages. Next.js refuses requests from other sites; the input is
 * checked here; the database function finds out who is asking and decides what they may do.
 */
export async function change<N extends ChangeName>(name: N, input: ChangeInput<N>): Promise<ChangeResult> {
  if (!Object.hasOwn(CHANGES, name)) return { ok: false, message: "Unknown action." }
  const { fn, input: schema } = CHANGES[name]
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." }
  return run(name, () => asUser(fn, parsed.data as object))
}

/**
 * Which birth details other people may see. The chart is worked out here from the person's own saved
 * details, never taken from the browser, and only the ten signs are stored with the choice.
 */
export async function shareBirth(input: BirthInput): Promise<ChangeResult> {
  const parsed = birthSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: "Please check the form." }
  return run("birth", async () => {
    let signs: Record<string, number> | null = null
    if (parsed.data.chart !== "private" || parsed.data.placements !== "private") {
      const own = (await listAccountCharts())?.find((c) => c.isSelf)
      if (!own) throw new ResearchError("Add your birth details to your account first.", 409)
      const chart = computeBirthChart(own.input, own.options)
      signs = Object.fromEntries(BODIES.map((b) => [b, b === "Ascendant" ? chart.ascendant.sign : chart.planets.find((p) => p.id === b)!.sign]))
    }
    return asUser("connect_birth_save", { p: { ...parsed.data, signs } })
  })
}

/**
 * From the first-run setup: show some birth details on a professional profile. A profile is made for
 * this when there is none yet. Everyone can see a new one unless the person chose
 * otherwise in the same step; `audience` is null when they left it alone. No birth detail is shared unless a detail was set to something other than private.
 */
export async function showcaseBirth(name: string, kind: Kind, audience: ProfileAudience | null, input: BirthInput): Promise<ChangeResult> {
  const join = CHANGES.join.input.safeParse({ p_name: name, p_kind: kind })
  if (!join.success) return { ok: false, message: join.error.issues[0]?.message ?? "Please check the form." }
  const made = await run("join", async () => {
    await asUser("connect_join", join.data)
    // Only the choice made in this step; an existing profile keeps its setting unless one was made.
    if (audience) await asUser("connect_audience_set", { p_audience: CHANGES.profileAudience.input.parse({ p_audience: audience }).p_audience })
  })
  return made.ok ? shareBirth(input) : made
}
