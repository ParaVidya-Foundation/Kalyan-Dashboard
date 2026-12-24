"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { ChevronRight, LockKeyhole } from "lucide-react"
import { useAuth, usePreferences } from "@/components/auth/auth-provider"
import { SignInDialog } from "@/components/auth/lazy-sign-in-dialog"
import type { RectificationResult } from "@/lib/astro/rectification/engine"
import type { RectificationInput } from "@/lib/astro/rectification/schema"
import { formatBirthDate, formatDay } from "@/lib/format-birth"
import { useTr } from "@/lib/i18n"
import { CallError, EMPTY_DRAFT, calculate, dropDraft, keepDraft, loadReports, readDraft, toDraft, toRequest, type Draft, type SavedRectification } from "@/lib/rectification/client"
import { Results } from "./results"
import { Wizard } from "./wizard"

/** /birth-time-rectification: the questions, then the result. Nothing is stored in the account until the person saves it. */
export function Rectification() {
  const tr = useTr()
  const { status, user, refresh } = useAuth()
  const prefs = usePreferences()
  const owner = user?.id ?? null
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [asking, setAsking] = useState(false)
  const [done, setDone] = useState<{ request: RectificationInput; result: RectificationResult } | null>(null)
  const top = useRef<HTMLDivElement>(null)

  // Another account in this tab starts empty, without the result of the one before.
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (status === "loading") return
    if (last.current && last.current !== owner) setDone(null)
    last.current = owner
    setDraft(readDraft(owner) ?? EMPTY_DRAFT)
    setReady(true)
  }, [status, owner])
  const change = useCallback((patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch })), [])
  useEffect(() => {
    if (ready && draft !== EMPTY_DRAFT) keepDraft(draft, owner)
  }, [draft, ready, owner])

  const run = useCallback(async () => {
    setBusy(true)
    setProblem(null)
    try {
      const request = { ...toRequest(draft), options: { ayanamsa: prefs.ayanamsa, nodeType: prefs.nodeType, dashaYear: prefs.dashaYear } }
      setDone({ request, result: await calculate(request) })
      setTimeout(() => top.current?.focus())
      window.scrollTo({ top: 0 })
    } catch (e) {
      if (e instanceof CallError && e.status === 401) {
        void refresh()
        setAsking(true)
      } else setProblem(e instanceof Error ? e.message : "Something went wrong. Please try again.")
    }
    setBusy(false)
  }, [draft, prefs, refresh])

  if (done)
    return (
      <div ref={top} tabIndex={-1} className="mx-auto w-full max-w-6xl pb-10 outline-none">
        <Results {...done} onEdit={() => (setDraft(toDraft(done.request)), setDone(null))} onRestart={() => (dropDraft(), setDraft(EMPTY_DRAFT), setDone(null))} />
      </div>
    )
  return (
    <div className="mx-auto w-full max-w-4xl pb-10">
      <header className="mb-6">
        <h1 className="font-playfair text-3xl text-stone-900 sm:text-4xl">{tr("Birth Time Rectification")}</h1>
        <p className="mt-2 max-w-2xl text-pretty text-stone-700">{tr("Compare the possible birth times with what has happened in life, and see which times fit the rules of Jyotish best.")}</p>
        <p className="mt-3 max-w-2xl rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-sm text-stone-700">{tr("No method can prove a birth time. In the one published test we found, timing techniques did no better than chance. A birth certificate or hospital record is always better evidence.")}</p>
      </header>
      {ready ? <Wizard draft={draft} onChange={change} onSubmit={() => (status === "guest" ? setAsking(true) : void run())} busy={busy} problem={problem} /> : <div className="h-96 rounded-3xl bg-stone-100 motion-safe:animate-pulse" />}
      <p className="mt-4 flex items-start gap-2 text-[13px] text-stone-600">
        <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        {tr("Your entries stay in this tab until you calculate. The calculation runs on our server and is not kept unless you save the report.")}
      </p>
      {status === "signed-in" && <SavedList key={owner} />}
      <SignInDialog
        open={asking}
        title="Sign in to compare the times"
        text="Your entries are kept in this tab. We'll continue as soon as you're signed in."
        next="/birth-time-rectification"
        onClose={() => setAsking(false)}
        onSignedIn={() => (setAsking(false), void run())}
      />
    </div>
  )
}

function SavedList() {
  const tr = useTr()
  const [reports, setReports] = useState<SavedRectification[] | null>(null)
  useEffect(() => void loadReports().then(setReports, () => {}), [])
  if (!reports?.length) return null
  return (
    <section className="mt-8">
      <h2 className="font-playfair text-xl text-stone-900">{tr("Saved reports")}</h2>
      <ul className="mt-3 divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
        {reports.map((r) => (
          <li key={r.id}>
            <Link href={`/birth-time-rectification/${r.id}`} className="flex items-center gap-3 rounded-2xl px-4 py-3 outline-none transition-colors hover:bg-amber-50/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500">
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium text-stone-900">{r.label}</span>
                <span className="block text-sm text-stone-600">
                  {formatDay(r.savedAt, "Asia/Kolkata")}
                  {r.confirmed && <> · {tr("Your chosen time: {time}", { time: `${formatBirthDate(r.confirmed.date)}, ${r.confirmed.time}` })}</>}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-stone-500" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
