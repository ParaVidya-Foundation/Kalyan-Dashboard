import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { PASS, progressOf, QUESTIONS, STAGES, streakOf, type Saved } from "@/lib/education/course"
import { ENTRIES } from "@/lib/library"
import { connectLab, type Lab, type User } from "@/test/support/connect"
import { grade, questionsOf, TESTS } from "../questions"

/** The learning path: the sums, the grading, and that nobody can read or write another person's results. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
const jar = new Map<string, string>()
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name: string, value: string) => void jar.set(name, value) }),
  headers: async () => new Headers(),
}))
const nothing: Saved = { lessons: [], attempts: [], days: [] }
const attempt = (stage: string, score: number) => ({ id: `${stage}${score}`, stage, score, max: 6, pass: 4, at: "2026-01-02T00:00:00Z" })

describe("the course", () => {
  it("has material that exists and a full test with one right answer per question for every stage", () => {
    const known = new Set(ENTRIES.map((e) => e.slug))
    expect(STAGES.flatMap((s) => s.lessons).filter((l) => !known.has(l))).toEqual([])
    expect(Object.keys(TESTS)).toEqual(STAGES.map((s) => s.id))
    for (const s of STAGES) {
      const shown = questionsOf(s.id)
      expect(shown.length, s.id).toBe(QUESTIONS)
      for (const q of shown) expect(new Set(q.options).size, q.question).toBe(4)
      const { right } = grade(s.id, [])
      expect(right.map((r, i) => shown[i].options[r])).toEqual(TESTS[s.id].map((q) => q[1]))
      expect(grade(s.id, right).score).toBe(QUESTIONS)
    }
  })
  it("starts at zero with only the first stage open", () => {
    const p = progressOf(nothing, "2026-01-05")
    expect(p).toMatchObject({ percent: 0, completed: 0, inProgress: 0, locked: 15, tests: 0, average: null, best: null, streak: 0 })
    expect([p.next?.id, p.stages[0].state]).toEqual([STAGES[0].id, "available"])
  })
  it("a passed test opens the next stage; a stage is complete with its material read too", () => {
    const [one, two] = STAGES
    const p = progressOf({ ...nothing, attempts: [attempt(one.id, 5), attempt(one.id, 2)] }, "2026-01-05")
    expect(p.stages.slice(0, 3).map((s) => s.state)).toEqual(["in-progress", "available", "locked"])
    expect(p).toMatchObject({ tests: 2, average: 58, best: 83 })
    const q = progressOf({ ...nothing, attempts: [attempt(one.id, 5)], lessons: [...one.lessons.map((lesson) => ({ stage: one.id, lesson })), { stage: one.id, lesson: "made-up" }] }, "2026-01-05")
    expect([q.stages[0].state, q.completed, q.next?.id]).toEqual(["completed", 1, two.id])
  })
  it("a streak counts days in a row up to today or yesterday", () => {
    expect(streakOf(["2026-01-05", "2026-01-04", "2026-01-02"], "2026-01-05")).toBe(2)
    expect(streakOf(["2026-01-04", "2026-01-03"], "2026-01-05")).toBe(2)
    expect(streakOf(["2026-01-03"], "2026-01-05")).toBe(0)
  })
})

describe("saved progress", () => {
  let lab: Lab, a: User, b: User
  const as = async (user: User | null) => {
    jar.clear()
    if (!user) return
    const { createSupabaseServerClient } = await import("../../supabase")
    const { error } = await (await createSupabaseServerClient()).auth.signInWithPassword({ email: user.email, password: user.password })
    if (error) throw error
  }
  beforeAll(async () => {
    lab = await connectLab()
    for (const [name, value] of Object.entries(lab.local.env)) vi.stubEnv(name, value)
    ;[a, b] = [await lab.local.createUser("learner-a@kalyan.test"), await lab.local.createUser("learner-b@kalyan.test")]
  })
  afterAll(async () => {
    vi.unstubAllEnvs()
    await lab?.close()
  })
  beforeEach(() => void vi.resetModules())
  const actions = () => import("@/lib/education/actions")

  it("results can only be written by the server, and tables can't be reached", async () => {
    const forged = { p_user: a.id, p_stage: "signs", p_score: 6, p_max: 6, p_pass: 4, p_answers: [0] }
    for (const who of ["guest", a, b] as const) await lab.refused(who, "education_attempt_add", forged)
    for (const table of ["education_attempts", "education_lessons"])
      for (const who of ["guest", "server", a] as const) {
        const r = await fetch(`${lab.local.url}/rest/v1/${table}?select=*`, { headers: { apikey: who === "server" ? lab.local.env.SUPABASE_SECRET_KEY : lab.local.env.SUPABASE_PUBLISHABLE_KEY, ...(typeof who === "object" ? { authorization: `Bearer ${lab.local.token(who, "aal1")}` } : {}) } })
        expect(r.ok, table).toBe(false)
      }
    await lab.refused("guest", "education_progress")
  })
  it("the server grades, saves for the signed-in person only, and keeps later stages shut", async () => {
    const { submitTest, setLesson } = await actions()
    const [one, two] = STAGES
    await as(a)
    expect(await submitTest(two.id, [0, 0, 0, 0, 0, 0])).toMatchObject({ ok: false, message: expect.stringMatching(/before this one/) })
    const { right } = grade(one.id, [])
    const wrong = right.map((r, i) => (i < QUESTIONS - PASS + 1 ? (r + 1) % 4 : r))
    expect(await submitTest(one.id, wrong)).toMatchObject({ ok: true, score: PASS - 1, passed: false, saved: true })
    expect(await submitTest(one.id, right)).toMatchObject({ ok: true, score: 6, passed: true, saved: true })
    for (const bad of [[], [0], [9, 0, 0, 0, 0, 0], "x"]) expect((await submitTest(one.id, bad as number[])).ok).toBe(false)
    expect((await setLesson(one.id, one.lessons[0], true)).ok).toBe(true)
    expect((await setLesson(one.id, "not-in-this-stage", true)).ok).toBe(false)
    const mine = await lab.good(a, "education_progress")
    expect([mine.attempts.length, mine.lessons, mine.days.length]).toEqual([2, [{ stage: one.id, lesson: one.lessons[0] }], 1])
    expect(progressOf(mine, mine.today)).toMatchObject({ tests: 2, best: 100, streak: 1 })
    expect(await lab.good(b, "education_progress")).toMatchObject({ attempts: [], lessons: [], days: [] })
  })
  it("a guest can try the first test; nothing is kept", async () => {
    const { submitTest, setLesson } = await actions()
    await as(null)
    expect(await submitTest(STAGES[0].id, [0, 0, 0, 0, 0, 0])).toMatchObject({ ok: true, saved: false })
    expect((await submitTest(STAGES[1].id, [0, 0, 0, 0, 0, 0])).ok).toBe(false)
    expect((await setLesson(STAGES[0].id, STAGES[0].lessons[0], true)).ok).toBe(false)
    expect((await lab.sql("select count(*)::int as n from public.education_attempts"))[0].n).toBe(2)
  })
})
