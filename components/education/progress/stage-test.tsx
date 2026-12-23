"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check, X } from "lucide-react"
import { Btn } from "@/components/research/library/kit"
import { stageHref } from "@/lib/education/course"
import { btn } from "@/components/research/library/styles"
import { submitTest, type TestResult } from "@/lib/education/actions"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type Props = { stage: string; questions: { question: string; options: string[] }[]; pass: number; next: { href: string; title: string } | null; signedIn: boolean }

/** A stage's test. The answers are checked on the server, which also keeps the result. */
export function StageTest({ stage, questions, pass, next, signedIn }: Props) {
  const tr = useTr()
  const router = useRouter()
  const top = useRef<HTMLDivElement>(null)
  const [chosen, setChosen] = useState<(number | null)[]>(() => questions.map(() => null))
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<TestResult | null>(null)
  const done = result?.ok ? result : null
  const left = chosen.filter((c) => c === null).length

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (left || busy) return
    setBusy(true)
    const answer = await submitTest(stage, chosen as number[]).catch((): TestResult => ({ ok: false, message: "Couldn't reach the server. Please try again." }))
    setBusy(false)
    setResult(answer)
    if (answer.ok) {
      top.current?.scrollIntoView({ block: "start" })
      if (answer.saved) router.refresh()
    }
  }
  const again = () => {
    setChosen(questions.map(() => null))
    setResult(null)
    top.current?.scrollIntoView({ block: "start" })
  }

  return (
    <div ref={top} className="scroll-mt-24">
      {done && (
        <div role="status" className={cn("mb-6 rounded-2xl border p-5 sm:p-6", done.passed ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50")}>
          <p className="text-2xl font-semibold tabular-nums text-stone-900">{tr("{score} of {max} right", { score: done.score, max: done.max })}</p>
          <p className="mt-1 text-stone-800">{done.passed ? tr("You passed this test.") : tr("{pass} right answers are needed to pass. You can try again whenever you like.", { pass })}</p>
          {!done.saved && <p className="mt-1 text-sm text-stone-700">{tr("This result isn't saved. Sign in to keep your progress and open the next stages.")}</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            {done.passed && done.saved && next && <Link href={next.href} className={btn()}>{tr("Next stage")}: {tr(next.title)}</Link>}
            {!signedIn && <Link href={`/login?next=${encodeURIComponent(stageHref(stage))}`} className={btn()}>{tr("Sign in")}</Link>}
            <Btn tone="plain" onClick={again}>{tr("Take the test again")}</Btn>
          </div>
        </div>
      )}
      <form onSubmit={submit} className="space-y-5">
        {questions.map((q, i) => (
          <fieldset key={q.question} disabled={!!done || busy} className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <legend className="float-left mb-4 w-full font-semibold text-stone-900">{i + 1}. {q.question}</legend>
            <div className="clear-both space-y-2">
              {q.options.map((o, k) => {
                const right = done?.right[i] === k, wrong = !!done && chosen[i] === k && !right
                return (
                  <label key={o} className={cn("flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 text-stone-900 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-600", right ? "border-emerald-600 bg-emerald-50" : wrong ? "border-red-400 bg-red-50" : chosen[i] === k ? "border-amber-700 bg-amber-50" : "border-stone-200 hover:border-stone-400")}>
                    <input type="radio" name={`q${i}`} checked={chosen[i] === k} onChange={() => setChosen(chosen.map((c, n) => (n === i ? k : c)))} className="size-4 shrink-0 accent-amber-700" />
                    <span className="min-w-0 flex-1">{o}</span>
                    {right && <span className="flex items-center gap-1 text-sm font-medium text-emerald-900"><Check className="size-4" aria-hidden />{tr("Right answer")}</span>}
                    {wrong && <span className="flex items-center gap-1 text-sm font-medium text-red-900"><X className="size-4" aria-hidden />{tr("Your answer")}</span>}
                  </label>
                )
              })}
            </div>
          </fieldset>
        ))}
        {result && !result.ok && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">{tr(result.message)}</p>}
        {!done && <div className="flex flex-wrap items-center gap-4"><Btn type="submit" busy={busy} disabled={left > 0}>{tr("Check my answers")}</Btn>{left > 0 && <p className="text-sm text-stone-600">{tr("{n} questions left", { n: left })}</p>}</div>}
      </form>
    </div>
  )
}
