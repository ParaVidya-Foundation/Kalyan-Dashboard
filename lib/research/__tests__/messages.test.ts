import { readdirSync, readFileSync } from "node:fs"
import { expect, it } from "vitest"
import { SECTIONS, STAGES } from "@/lib/education/course"
import { REFUSALS, SUBJECTS } from "../messages"

const sql = readdirSync("supabase/migrations").map((f) => readFileSync(`supabase/migrations/${f}`, "utf8")).join("\n")

it("lists only texts the database has", () => {
  expect([...REFUSALS, ...SUBJECTS].filter((m) => !sql.includes(m.replace(/'/g, "''")))).toEqual([])
})

it.each(["hi-IN", "bn-IN", "mr-IN", "te-IN", "ta-IN"])("has the subjects and the learning path in %s", (locale) => {
  const known = new Set(Object.keys(JSON.parse(readFileSync(`locales/${locale}.json`, "utf8"))))
  const course = [...SECTIONS.flatMap((s) => [s.label, s.subtitle]), ...STAGES.flatMap((s) => [s.title, s.description])]
  expect([...REFUSALS, ...SUBJECTS, ...course].filter((m) => !known.has(m))).toEqual([])
})
