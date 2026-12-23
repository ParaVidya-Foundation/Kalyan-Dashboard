import Link from "next/link"
import { ArrowRight, Flame } from "lucide-react"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { btn } from "@/components/research/library/styles"
import { stageHref, type Attempt, type Progress } from "@/lib/education/course"
import { T } from "@/lib/i18n"
import { Attempts, Roadmap } from "./parts"
import { ScoreChart } from "./score-chart"

const R = 52, ROUND = 2 * Math.PI * R
const Figure = ({ label, value }: { label: string; value: string | number }) => <div className="bg-white p-4 sm:p-5"><dt className="text-sm text-stone-600"><T>{label}</T></dt><dd className="mt-1 text-2xl font-semibold tabular-nums text-stone-900">{value}</dd></div>

/** Your own progress along the learning path (docs/education-progress.md). */
export function ProgressDashboard({ progress: p }: { progress: Progress & { attempts: Attempt[] } }) {
  const known = p.attempts
  return (
    <DashboardShell title="Your learning path" description="Sixteen stages of Vedic astrology. Read the material, pass the test, and the next stage opens.">
      <div data-own-profile className="space-y-14">
        <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="flex flex-wrap items-center gap-6 rounded-2xl border border-stone-200 bg-white p-6">
            <div className="relative size-32 shrink-0">
              <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden><circle cx="60" cy="60" r={R} fill="none" strokeWidth="9" className="stroke-stone-200" /><circle cx="60" cy="60" r={R} fill="none" strokeWidth="9" strokeLinecap="round" className="stroke-amber-700" strokeDasharray={ROUND} strokeDashoffset={ROUND * (1 - p.percent / 100)} opacity={p.percent ? 1 : 0} /></svg>
              <p className="absolute inset-0 grid place-items-center text-3xl font-semibold tabular-nums text-stone-900">{p.percent}%</p>
            </div>
            <div className="min-w-40 flex-1">
              <h2 className="font-semibold text-stone-900"><T>Whole course</T></h2>
              <p className="mt-1 text-sm text-stone-600"><T v={{ n: p.completed, total: p.stages.length }}>{"{n} of {total} stages completed"}</T></p>
              {p.streak > 0 && <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-stone-900"><Flame className="size-4 text-amber-700" aria-hidden />{p.streak === 1 ? <T>1 day of learning in a row</T> : <T v={{ n: p.streak }}>{"{n} days of learning in a row"}</T>}</p>}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 sm:grid-cols-3">
            <Figure label="Completed" value={p.completed} /><Figure label="In progress" value={p.inProgress} /><Figure label="Locked" value={p.locked} />
            <Figure label="Tests taken" value={p.tests} /><Figure label="Average score" value={p.average === null ? "–" : `${p.average}%`} /><Figure label="Best score" value={p.best === null ? "–" : `${p.best}%`} />
          </dl>
        </section>

        {p.next ? (
          <section className="flex flex-wrap items-center justify-between gap-5 rounded-2xl bg-stone-900 p-6 text-white sm:p-8">
            <div className="min-w-0 max-w-xl"><p className="text-sm text-stone-300"><T>Recommended next</T></p><h2 className="mt-1 font-playfair text-2xl font-semibold"><T>{p.next.title}</T></h2><p className="mt-1 text-stone-300"><T>{p.next.description}</T></p></div>
            <Link href={stageHref(p.next.id)} className={btn("plain")}>{p.next.state === "in-progress" ? <T>Continue</T> : <T>Start</T>}<ArrowRight aria-hidden /></Link>
          </section>
        ) : <p className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 font-medium text-emerald-950"><T>You have completed the whole course.</T></p>}

        <section aria-labelledby="stages"><h2 id="stages" className="mb-6 text-xl font-semibold text-stone-900"><T>Stages</T></h2><Roadmap stages={p.stages} next={p.next?.id ?? null} /></section>

        <section aria-labelledby="results" className="space-y-5">
          <h2 id="results" className="text-xl font-semibold text-stone-900"><T>Test results</T></h2>
          {known.length ? (
            <>
              <ScoreChart attempts={known} />
              <Attempts items={known.slice(0, 8)} />
              {known.length > 8 && <details><summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-medium text-amber-800"><T v={{ n: known.length - 8 }}>{"Show {n} earlier results"}</T></summary><div className="mt-3"><Attempts items={known.slice(8)} /></div></details>}
            </>
          ) : <p className="rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-600"><T>No tests taken yet. Your scores and history will appear here.</T></p>}
        </section>
        <p className="text-sm text-stone-600"><T>Only you can see your progress and marks.</T></p>
      </div>
    </DashboardShell>
  )
}

