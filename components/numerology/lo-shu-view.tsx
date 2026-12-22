"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { Download, Loader2 } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { loadContent, ownBirth } from "@/lib/numerology/client"
import { buildReport, type Report } from "@/lib/numerology/report"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { LoShuReport } from "./lo-shu-report"

const BUTTON = "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-stone-900 px-5 text-base font-semibold text-white outline-none transition-colors hover:bg-stone-700 focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 disabled:opacity-60"
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.")
type State = { kind: "loading" } | { kind: "none" } | { kind: "error"; text: string } | { kind: "ready"; report: Report; name: string }

/**
 * The signed-in person's report, made from the birth date in their account: nothing is asked and nothing is stored.
 * Calculated in the browser.
 */
export function LoShuView() {
  const { status } = useAuth()
  const [state, setState] = useState<State>({ kind: "loading" })
  const load = useCallback(async () => {
    setState({ kind: "loading" })
    try {
      const [content, own] = await Promise.all([loadContent(), ownBirth()])
      if (!own) return setState({ kind: "none" })
      const methods = content.method.filter((m) => m.enabled)
      // The fuller of the two usual methods. The report marks what the date alone gives, so both can be read from it.
      const method = methods.find((m) => m.adds.length === 2) ?? methods[0]
      setState({ kind: "ready", report: buildReport(own.date, method.id, content), name: own.name })
    } catch (e) {
      setState({ kind: "error", text: message(e) })
    }
  }, [])
  useEffect(() => {
    if (status === "signed-in") void load()
  }, [status, load])

  if (status === "guest") return <Start text="Sign in to see your grid. It is made from the date of birth in your account." href="/login?next=/numerology/lo-shu-grid" label="Sign in" />
  if (state.kind === "none") return <Start text="Your account has no date of birth yet. Add your birth details once, and your report appears here." href="/profile" label="Add birth details" />
  if (state.kind === "error") return <Start alert text={state.text} onClick={load} label="Try again" />
  if (state.kind === "loading") return <Waiting />
  return (
    <div className="mx-auto w-full max-w-[80rem] pb-10">
      <LoShuReport report={state.report} name={state.name} heading="h1" actions={<DownloadButton report={state.report} name={state.name} />} />
    </div>
  )
}

function DownloadButton({ report, name }: { report: Report; name: string }) {
  const tr = useTr()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const download = async () => {
    setBusy(true)
    setFailed(false)
    try {
      const { loadAssets, reportPdf } = await import("@/lib/numerology/pdf")
      const url = URL.createObjectURL(new Blob([(await reportPdf(report, await loadAssets(), name)) as BlobPart], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = "kalyan-lo-shu-grid.pdf"
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="no-print max-sm:w-full">
      <button type="button" disabled={busy} onClick={download} className={cn(BUTTON, "max-sm:w-full")}>{busy ? <Loader2 aria-hidden className="size-5 animate-spin" /> : <Download aria-hidden className="size-5" />}{tr("Download PDF")}</button>
      {failed && <p role="alert" className="mt-2 text-sm text-red-800">{tr("Something went wrong. Please try again.")}</p>}
    </div>
  )
}

function Waiting() {
  const tr = useTr()
  return (
    <div role="status" className="mx-auto w-full max-w-[80rem] space-y-6 pb-10">
      <span className="sr-only">{tr("Calculating…")}</span>
      <div className="h-96 animate-pulse rounded-3xl bg-amber-50" />
      <div className="grid gap-6 lg:grid-cols-2"><div className="h-[32rem] animate-pulse rounded-3xl bg-stone-100" /><div className="h-[32rem] animate-pulse rounded-3xl bg-stone-100" /></div>
    </div>
  )
}

/** For guests and accounts without a birth date: the empty square, what the report is, and the one next step. */
function Start({ text, label, href, onClick, alert }: { text: string; label: string; href?: string; onClick?: () => void; alert?: boolean }) {
  const tr = useTr()
  return (
    <div className="mx-auto w-full max-w-[80rem] pb-10 font-inter">
      <div className="flex flex-col gap-8 rounded-3xl border border-amber-200 bg-gradient-to-br from-amber-100 via-amber-50 to-white p-5 sm:p-10 lg:flex-row-reverse lg:items-center lg:gap-14">
        <div aria-hidden className="lo-shu-board grid aspect-square w-full max-w-72 shrink-0 grid-cols-3 gap-2 self-center rounded-3xl p-3">
          {[4, 9, 2, 3, 5, 7, 8, 1, 6].map((n) => <span key={n} className="grid place-items-center rounded-2xl border border-amber-200/25 bg-stone-800/90 font-playfair text-4xl lining-nums text-amber-100">{n}</span>)}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-playfair text-4xl font-semibold leading-tight text-stone-950 sm:text-5xl">{tr("Lo Shu Grid")}</h1>
          <p role={alert ? "alert" : undefined} className="mt-4 max-w-[60ch] text-lg leading-8 text-stone-900">{tr(text)}</p>
          <div className="mt-6">{href ? <Link href={href} className={BUTTON}>{tr(label)}</Link> : <button type="button" onClick={onClick} className={BUTTON}>{tr(label)}</button>}</div>
          <div className="mt-8 max-w-[65ch] space-y-3 text-base leading-7 text-stone-700">
            <p>{tr("In the Lo Shu square, every row, column and diagonal adds up to 15. The digits of your birth date are placed on the matching cells, and zeros are left out.")}</p>
            <p>{tr("The Driver (Mulank) is your day of birth reduced to one digit. The Conductor (Bhagyank) is the whole date reduced to one digit.")}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
