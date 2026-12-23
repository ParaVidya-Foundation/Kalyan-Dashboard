"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { Btn } from "@/components/research/library/kit"
import { useTr } from "@/lib/i18n"
import { loadReport, type FullRectification } from "@/lib/rectification/client"
import { Results, Waiting } from "./results"

const HOME = "/birth-time-rectification"

/** One saved report. The server gives it to its owner only. */
export function SavedReport({ id }: { id: string }) {
  const tr = useTr()
  const { status, user } = useAuth()
  const [report, setReport] = useState<FullRectification | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const load = useCallback(() => {
    setProblem(null)
    loadReport(id).then(setReport, (e) => setProblem(e instanceof Error ? e.message : "Something went wrong. Please try again."))
  }, [id])
  const owner = user?.id
  useEffect(() => {
    setReport(null)
    if (status === "signed-in" && owner) load()
  }, [status, owner, load])

  const back = <Link href={HOME} className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-stone-700 outline-none hover:text-stone-900 focus-visible:ring-2 focus-visible:ring-amber-500"><ArrowLeft className="size-4" aria-hidden />{tr("Birth Time Rectification")}</Link>
  if (status === "guest" || problem)
    return (
      <div className="mx-auto w-full max-w-6xl">
        {back}
        <div className="grid min-h-[40vh] place-items-center text-center">
          <div>
            <p className="mb-4 text-stone-700">{tr(problem ?? "Please sign in first.")}</p>
            {status === "guest" ? <Link href={`/login?next=${HOME}/${id}`} className="inline-flex min-h-12 items-center rounded-xl bg-stone-900 px-5 font-semibold text-white outline-none hover:bg-stone-700 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2">{tr("Sign in")}</Link> : <Btn onClick={load}>{tr("Try again")}</Btn>}
          </div>
        </div>
      </div>
    )
  if (!report) return <Waiting />
  return (
    <div className="mx-auto w-full max-w-6xl pb-10">
      {back}
      <Results {...report} onSaved={(saved) => setReport({ ...report, saved })} />
    </div>
  )
}
