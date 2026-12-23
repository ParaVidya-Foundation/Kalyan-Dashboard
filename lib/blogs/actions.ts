"use server"

import { revalidateTag } from "next/cache"
import { after } from "next/server"
import { fnOf, type DeskName } from "@/lib/blogs/desks"
import { joinSchema } from "@/lib/blogs/join"
import type { ChangeResult } from "@/lib/research/types"
import { sweepFiles, sweepQuietly } from "@/lib/server/blog/files"
import { AI_BLOGS, BLOGS } from "@/lib/server/blog/read"
import { asUser, ResearchError } from "@/lib/server/research/db"
import { CHANGES, type BlogMe, type ChangeInput, type ChangeName, type Editing, type Revision, type RevisionLine } from "./types"

async function run(name: string, work: () => Promise<unknown>): Promise<ChangeResult> {
  try {
    return { ok: true, data: (await work()) ?? null }
  } catch (error) {
    if (error instanceof ResearchError) return { ok: false, message: error.status === 503 ? "The blog isn't available right now. Please try again later." : error.message, needs: error.needs }
    console.error("[blogs]", name, error instanceof Error ? error.message : "failed")
    return { ok: false, message: "Something went wrong. Please try again." }
  }
}

/**
 * Every change to articles apart from saving their text. Next.js refuses requests from other sites; the input is
 * checked here; the database function finds out who is asking and decides what they may do.
 */
export async function change<N extends ChangeName>(name: N, input: ChangeInput<N>): Promise<ChangeResult> {
  if (!Object.hasOwn(CHANGES, name)) return { ok: false, message: "Unknown action." }
  const { fn, input: schema, live } = CHANGES[name]
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." }
  return run(name, async () => {
    const data = await asUser(fn, parsed.data as object)
    const desk: DeskName = name === "aiSubmit" || name === "aiAct" ? "ai" : "blog"
    if (live) revalidateTag(desk === "ai" ? AI_BLOGS : BLOGS)
    if (desk === "ai" || name === "submit" || name === "act") after(() => sweepQuietly(desk))
    return data
  })
}

/** The first article needs the name that will stand above it: a professional profile, private until its owner decides otherwise. */
export async function joinAuthors(input: { name: string; kind: string }): Promise<ChangeResult> {
  const parsed = joinSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." }
  return run("join", () => asUser("connect_join", { p_name: parsed.data.name, p_kind: parsed.data.kind }))
}

/** Only two names can come out of what a browser sends. */
const deskOf = (desk: unknown): DeskName => (desk === "ai" ? "ai" : "blog")
/** The article as the database has it now, after a conflict. */
export const latest = async (id: string, desk?: DeskName): Promise<ChangeResult> => run("latest", () => asUser<Editing>(fnOf(deskOf(desk), "editor"), { p_id: String(id) }))
export const history = async (id: string, desk?: DeskName): Promise<ChangeResult> => run("history", () => asUser<RevisionLine[]>(fnOf(deskOf(desk), "history"), { p_id: String(id) }))
export const revision = async (id: string, no: number, desk?: DeskName): Promise<ChangeResult> => run("revision", () => asUser<Revision | null>(fnOf(deskOf(desk), "revision"), { p_id: String(id), p_no: Number(no) }))

/** For administrators: delete stored files nothing refers to. The permission is asked of the database first. */
export async function cleanFiles(): Promise<ChangeResult> {
  return run("clean", async () => {
    const me = await asUser<BlogMe | null>("blog_me")
    if (!me?.manage || me.needsMfa) throw new ResearchError(me?.needsMfa ? "Please confirm your two-step sign-in first." : "You don't have access to this.", 403, me?.needsMfa ? "two-step" : undefined)
    return sweepFiles()
  })
}
