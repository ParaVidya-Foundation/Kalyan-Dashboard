"use server"

import { z } from "zod"
import type { ChangeResult } from "@/lib/research/types"
import { grade } from "@/lib/server/education/questions"
import { loadProgress } from "@/lib/server/education/progress"
import { asServer, asUser, ResearchError } from "@/lib/server/research/db"
import { getSessionUser } from "@/lib/server/session"
import { PASS, QUESTIONS, STAGES, stageById } from "./course"

const failed = (error: unknown): { ok: false; message: string } => {
  if (error instanceof ResearchError) return { ok: false, message: error.status === 503 ? "Your progress can't be saved at the moment. Please try again later." : error.message }
  console.error("[education]", error instanceof Error ? error.message : "failed")
  return { ok: false, message: "Something went wrong. Please try again." }
}

/** Mark a lesson as read, or not. */
export async function setLesson(stageId: string, lesson: string, read: boolean): Promise<ChangeResult> {
  const stage = stageById(String(stageId))
  if (!stage?.lessons.includes(String(lesson))) return { ok: false, message: "Please check the form." }
  try {
    await asUser("education_lesson_set", { p_stage: stage.id, p_lesson: lesson, p_read: read === true })
    return { ok: true, data: null }
  } catch (error) {
    return failed(error)
  }
}

export type TestResult = { ok: true; score: number; max: number; passed: boolean; right: number[]; saved: boolean } | { ok: false; message: string }
const answersSchema = z.array(z.number().int().min(0).max(3)).length(QUESTIONS)

/**
 * Grades a test here, never in the browser, and saves the result for signed-in people. Whether the stage
 * is open is checked again. Guests can try the first stage; nothing is kept.
 */
export async function submitTest(stageId: string, input: number[]): Promise<TestResult> {
  const stage = stageById(String(stageId))
  const answers = answersSchema.safeParse(input)
  if (!stage || !answers.success) return { ok: false, message: "Please answer every question." }
  try {
    const user = await getSessionUser()
    const signedIn = user?.status === "active"
    const progress = signedIn ? await loadProgress() : null
    if (signedIn && !progress) return { ok: false, message: "Your progress can't be saved at the moment. Please try again later." }
    const before = STAGES[stage.step - 2]
    if (before && !progress?.stages.find((s) => s.id === before.id)?.passed) return { ok: false, message: signedIn ? "Pass the test of the stage before this one first." : "Please sign in first." }
    const { score, max, right } = grade(stage.id, answers.data)
    if (signedIn) await asServer("education_attempt_add", { p_user: user.id, p_stage: stage.id, p_score: score, p_max: max, p_pass: PASS, p_answers: answers.data })
    return { ok: true, score, max, passed: score >= PASS, right, saved: signedIn }
  } catch (error) {
    return failed(error)
  }
}
