import type { ReactNode } from "react"
import Link from "next/link"
import { Check, CircleDashed, CirclePlay, LockKeyhole } from "lucide-react"
import { When } from "@/components/research/library/kit"
import { PASS, passedTest, percentOf, QUESTIONS, SECTIONS, stageById, stageHref, type Attempt, type StageProgress, type StageState } from "@/lib/education/course"
import { T } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Shared by the progress page and the stage pages. Every number comes from the database. */

export const STATES: Record<StageState, { label: string; icon: ReactNode; pill: string; dot: string }> = {
  completed: { label: "Completed", icon: <Check aria-hidden />, pill: "bg-emerald-50 text-emerald-900 ring-emerald-200", dot: "bg-emerald-700 text-white" },
  "in-progress": { label: "In progress", icon: <CirclePlay aria-hidden />, pill: "bg-amber-50 text-amber-950 ring-amber-300", dot: "bg-amber-700 text-white" },
  available: { label: "Ready to start", icon: <CircleDashed aria-hidden />, pill: "bg-white text-stone-800 ring-stone-300", dot: "bg-white text-amber-800 ring-2 ring-amber-700" },
  locked: { label: "Locked", icon: <LockKeyhole aria-hidden />, pill: "bg-stone-100 text-stone-700 ring-stone-200", dot: "bg-stone-200 text-stone-600" },
}
export const StatePill = ({ state }: { state: StageState }) => (
  <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 [&_svg]:size-3.5", STATES[state].pill)}>{STATES[state].icon}<T>{STATES[state].label}</T></span>
)
export const Bar = ({ value, max, className }: { value: number; max: number; className?: string }) => (
  <span className={cn("block h-1.5 overflow-hidden rounded-full bg-stone-200", className)} aria-hidden><span className="block h-full rounded-full bg-amber-700" style={{ width: `${(value / max) * 100}%` }} /></span>
)

/** The 16 stages in order, on one line from top to bottom. */
export function Roadmap({ stages, next }: { stages: StageProgress[]; next: string | null }) {
  return (
    <div className="space-y-12">
      {SECTIONS.map((section) => (
        <section key={section.id} className="grid gap-x-10 gap-y-5 lg:grid-cols-[11rem_minmax(0,1fr)]">
          <div className="lg:sticky lg:top-24 lg:self-start"><h3 className="font-playfair text-2xl font-semibold text-stone-900"><T>{section.label}</T></h3><p className="mt-1 text-sm text-stone-600"><T>{section.subtitle}</T></p></div>
          <ol className="relative space-y-4 before:absolute before:bottom-6 before:left-[1.1875rem] before:top-6 before:w-px before:bg-stone-300">
            {stages.filter((s) => s.section === section.id).map((s) => (
              <li key={s.id} className="relative pl-14">
                <span className={cn("absolute left-0 top-5 grid size-10 place-items-center rounded-full text-sm font-semibold tabular-nums ring-4 ring-white [&_svg]:size-4", STATES[s.state].dot)}>{s.state === "completed" || s.state === "locked" ? STATES[s.state].icon : s.step}</span>
                <article className={cn("relative rounded-2xl border p-5 transition-colors focus-within:border-amber-600 hover:border-amber-500", s.id === next ? "border-amber-600 bg-amber-50/40" : "border-stone-200 bg-white")}>
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <p className="text-xs text-stone-600"><T v={{ step: s.step }}>{"Step {step}"}</T>{s.id === next && <b className="ml-2 font-semibold text-amber-900"><T>Recommended next</T></b>}</p>
                      <h4 className="mt-0.5 text-lg font-semibold text-stone-900"><Link href={stageHref(s.id)} className="outline-none after:absolute after:inset-0 after:rounded-2xl"><T>{s.title}</T></Link></h4>
                    </div>
                    <StatePill state={s.state} />
                  </div>
                  <p className="mt-1 text-sm text-stone-600"><T>{s.description}</T></p>
                  <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                    <div><dt className="text-stone-600"><T>Material</T></dt><dd className="mt-1 space-y-1.5 font-medium tabular-nums text-stone-900"><T v={{ n: s.read.length, total: s.lessons.length }}>{"{n} of {total} read"}</T><Bar value={s.read.length} max={s.lessons.length} /></dd></div>
                    <div><dt className="text-stone-600"><T>Test</T></dt><dd className="mt-1 font-medium text-stone-900">
                      {s.best ? <><T v={{ score: s.best.score, max: s.best.max }}>{"Best: {score} of {max}"}</T>{s.attempts.length > 1 && <span className="font-normal text-stone-600"> · <T v={{ n: s.attempts.length }}>{"taken {n} times"}</T></span>}</> : <T>Not taken yet</T>}
                      <span className="block font-normal text-stone-600"><T v={{ pass: PASS, max: QUESTIONS }}>{"{pass} of {max} to pass"}</T></span>
                    </dd></div>
                  </dl>
                </article>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

export const Result = ({ attempt: a }: { attempt: Attempt }) => passedTest(a)
  ? <span className="inline-flex items-center gap-1 font-medium text-emerald-900"><Check className="size-4" aria-hidden /><T>Passed</T></span>
  : <span className="font-medium text-amber-900"><T>Not passed</T></span>

/** Test results, newest first. */
export function Attempts({ items, name = true }: { items: Attempt[]; name?: boolean }) {
  const cell = "px-4 py-3 first:pl-5 last:pr-5"
  return (
    <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="border-b border-stone-200 text-stone-600"><tr>{[...(name ? ["Test"] : []), "Date", "Score", "Percent", "Result"].map((h) => <th key={h} scope="col" className={`${cell} font-medium`}><T>{h}</T></th>)}</tr></thead>
        <tbody className="divide-y divide-stone-200 tabular-nums text-stone-900">
          {items.map((a) => (
            <tr key={a.id}>
              {name && <td className={cell}><Link href={stageHref(a.stage)} className="font-medium underline-offset-4 hover:text-amber-800 hover:underline"><T>{stageById(a.stage)?.title ?? a.stage}</T></Link></td>}
              <td className={cell}><When at={a.at} /></td><td className={cell}>{a.score}/{a.max}</td><td className={cell}>{percentOf(a)}%</td><td className={cell}><Result attempt={a} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
