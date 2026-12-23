import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronRight, LockKeyhole } from "lucide-react"
import { Lessons } from "@/components/education/progress/lessons"
import { Attempts, StatePill } from "@/components/education/progress/parts"
import { StageTest } from "@/components/education/progress/stage-test"
import { btn, LINK } from "@/components/research/library/styles"
import { PASS, PATH_HREF, QUESTIONS, STAGES, stageById, stageHref } from "@/lib/education/course"
import { T } from "@/lib/i18n"
import { ENTRIES, stripLinks } from "@/lib/library"
import { pageMetadata } from "@/lib/seo"
import { loadProgress } from "@/lib/server/education/progress"
import { questionsOf } from "@/lib/server/education/questions"
import { getSessionUser } from "@/lib/server/session"

type Props = { params: Promise<{ stage: string }> }
export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const stage = stageById((await params).stage)
  if (!stage) notFound()
  return pageMetadata({ title: `${stage.title}: Step ${stage.step} of the Vedic Astrology Roadmap`, description: `${stage.description} Reading material and a short test.`, path: stageHref(stage.id), image: "education" })
}

/** One stage: its material, its test and your results. */
export default async function StagePage({ params }: Props) {
  const stage = stageById((await params).stage)
  if (!stage) notFound()
  const user = await getSessionUser().catch(() => null)
  const signedIn = user?.status === "active"
  const progress = signedIn ? await loadProgress() : null
  const mine = progress?.stages.find((s) => s.id === stage.id)
  const before = STAGES[stage.step - 2], after = STAGES[stage.step]
  const open = !before || !!progress?.stages.find((s) => s.id === before.id)?.passed
  const lessons = stage.lessons.flatMap((slug) => ENTRIES.filter((e) => e.slug === slug).map((e) => ({ slug, term: e.term, english: e.english, short: stripLinks(e.short) })))
  return (
    <div {...(signedIn ? { "data-own-profile": true } : {})} className="mx-auto max-w-4xl space-y-12 px-4 py-10 font-inter sm:px-6">
      <header>
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-stone-600"><Link href={PATH_HREF} className={LINK}><T>Your learning path</T></Link><ChevronRight className="size-4" aria-hidden /><T v={{ step: stage.step }}>{"Step {step}"}</T></nav>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2"><h1 className="font-playfair text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl"><T>{stage.title}</T></h1>{mine && <StatePill state={mine.state} />}</div>
        <p className="mt-2 text-stone-600"><T>{stage.description}</T></p>
      </header>

      <section aria-labelledby="material">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2"><h2 id="material" className="text-xl font-semibold text-stone-900"><T>Material</T></h2>{mine && <p className="text-sm tabular-nums text-stone-600"><T v={{ n: mine.read.length, total: stage.lessons.length }}>{"{n} of {total} read"}</T></p>}</div>
        <Lessons stage={stage.id} lessons={lessons} read={mine?.read ?? []} canMark={!!progress} />
        {!signedIn && <p className="mt-3 text-sm text-stone-600"><T>Sign in to mark what you have read and to keep your results.</T> <Link href={`/login?next=${encodeURIComponent(stageHref(stage.id))}`} className={LINK}><T>Sign in</T></Link></p>}
        {signedIn && !progress && <p role="alert" className="mt-3 text-sm text-amber-900"><T>Your progress can't be saved at the moment. Please try again later.</T></p>}
      </section>

      <section aria-labelledby="test">
        <h2 id="test" className="text-xl font-semibold text-stone-900"><T>Test</T></h2>
        <p className="mb-5 mt-1 text-sm text-stone-600"><T v={{ n: QUESTIONS, pass: PASS }}>{"{n} questions. {pass} right answers are needed to pass, and you can take it again."}</T></p>
        {open ? (
          <StageTest stage={stage.id} questions={questionsOf(stage.id)} pass={PASS} signedIn={signedIn} next={after ? { href: stageHref(after.id), title: after.title } : null} />
        ) : (
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-stone-200 bg-stone-50 p-6"><LockKeyhole className="size-5 text-stone-600" aria-hidden /><p className="min-w-0 flex-1 text-stone-800">{signedIn ? <T>Pass the test of the stage before this one first.</T> : <T>Sign in and pass the earlier tests to open this one.</T>}</p><Link href={stageHref(before.id)} className={btn("plain")}><T>{before.title}</T></Link></div>
        )}
      </section>

      {!!mine?.attempts.length && <section aria-labelledby="history"><h2 id="history" className="mb-4 text-xl font-semibold text-stone-900"><T>Your results</T></h2><Attempts items={mine.attempts} name={false} /></section>}
    </div>
  )
}
