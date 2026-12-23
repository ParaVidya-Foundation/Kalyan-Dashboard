"use server"

import { after } from "next/server"
import type { ChangeResult } from "@/lib/research/types"
import { planMine } from "@/lib/server/notices"
import { asUser, ResearchError } from "@/lib/server/research/db"
import { z } from "zod"
import { reminderSchema, settingsSchema, type NoticeSettings, type ReminderInput } from "./types"

/** Changes of the Notification Centre. Checked here; the database only ever touches the rows of whoever asks. */
async function run(work: () => Promise<unknown>): Promise<ChangeResult> {
  try {
    return { ok: true, data: (await work()) ?? null }
  } catch (error) {
    if (error instanceof ResearchError) return { ok: false, message: error.status === 503 ? "Reminders and alerts are not available at the moment. Please try again later." : error.message, needs: error.needs }
    console.error("[notices]", error instanceof Error ? error.message : "failed")
    return { ok: false, message: "Something went wrong. Please try again." }
  }
}

export async function saveNoticeSettings(input: NoticeSettings): Promise<ChangeResult> {
  const parsed = settingsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." }
  return run(async () => {
    await asUser("notices_settings_save", { p: parsed.data })
    after(() => planMine().catch((e) => console.error("[notices] plan", e instanceof Error ? e.message : "failed")))
  })
}

export async function saveReminder(input: ReminderInput): Promise<ChangeResult> {
  const parsed = reminderSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Please check the form." }
  return run(() => asUser("reminder_save", { p: parsed.data }))
}

export async function deleteReminder(id: string): Promise<ChangeResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: "Please check the form." }
  return run(() => asUser("reminder_delete", { p_id: id }))
}
