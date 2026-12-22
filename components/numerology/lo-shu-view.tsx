"use client"

import Link from "next/link"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowLeft, Calendar, Download, FolderOpen, Link2, Loader2, Printer, RefreshCw, Save, Trash2, UserRound } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { DateInput } from "@/components/forms/date-input"
import { CONTROL, FormAlert, FormField, PrimaryButton } from "@/components/forms/form-kit"
import { deleteSaved, loadContent, loadSaved, openSaved, ownBirthDate, saveReport, shareSaved, type SavedReport } from "@/lib/numerology/client"
import { EARLIEST, parseBirthDate } from "@/lib/numerology/lo-shu"
import { buildReport, showDate, type Report } from "@/lib/numerology/report"
import type { Content } from "@/lib/numerology/types"
import { dateTime, useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { LoShuReport } from "./lo-shu-report"

const BUTTON = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-300 bg-white px-3.5 text-sm font-medium text-stone-800 outline-none transition-colors hover:border-stone-400 hover:bg-stone-50 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50"
/** The reader's own calendar day. */
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.")

/**
 * Date of birth in, full report out, on one page. The report is calculated in the browser; the date
 * leaves the device only when a signed-in person saves the report.
 */
export function LoShuView() {
  const tr = useTr()
  const { status } = useAuth()
  const signedIn = status === "signed-in"
  const [content, setContent] = useState<Content | null>(null)
  const [date, setDate] = useState("")
  const [method, setMethod] = useState("")
  const [dateError, setDateError] = useState<string>()
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState<string | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [saved, setSaved] = useState<SavedReport | null>(null)
  const [list, setList] = useState<SavedReport[] | null>(null)
  const top = useRef<HTMLHeadingElement>(null)
  const form = useRef<HTMLFormElement>(null)

  const getContent = useCallback(async () => {
    const c = content ?? (await loadContent())
    setContent(c)
    return c
  }, [content])
  useEffect(() => {
    loadContent().then(setContent, () => undefined) // Tried again, with its message, on Calculate.
  }, [])
  const refreshList = useCallback(() => loadSaved().then(setList, () => setList(null)), [])
  useEffect(() => {
    if (signedIn) void refreshList()
    else setList(null)
  }, [signedIn, refreshList])

  /** One action at a time; its error is shown where the reader is. */
  const run = async (name: string, work: () => Promise<void>) => {
    if (busy) return
    setBusy(name)
    setError(undefined)
    try {
      await work()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(null)
    }
  }
  const show = (next: Report | null, record: SavedReport | null = null) => {
    setReport(next)
    setSaved(record)
    requestAnimationFrame(() => {
      top.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0 })
    })
  }
  const calculate = (d: string, m: string) =>
    run("calculate", async () => {
      const c = await getContent()
      const enabled = c.method.filter((x) => x.enabled)
      show(buildReport(d, (enabled.find((x) => x.id === m) ?? enabled[0]).id, c))
    })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    try {
      setDateError(undefined)
      void calculate(parseBirthDate(date, today()), method)
    } catch (err) {
      setDateError(message(err))
      form.current?.querySelector("input")?.focus()
    }
  }
  const open = (id: string) =>
    run(id, async () => {
      const x = await openSaved(id)
      setDate(x.saved.date)
      setMethod(x.saved.method)
      show(x.report, x.saved)
    })
  const remove = (r: SavedReport) => {
    if (!confirm(tr("Delete “{name}”? This can't be undone.", { name: r.label }))) return
    void run(r.id, async () => {
      await deleteSaved(r.id)
      await refreshList()
    })
  }
  const pdf = () =>
    run("pdf", async () => {
      if (!report) return
      const { reportPdf } = await import("@/lib/numerology/pdf")
      const url = URL.createObjectURL(new Blob([(await reportPdf(report, saved?.label)) as BlobPart], { type: "application/pdf" }))
      const a = document.createElement("a")
      a.href = url
      a.download = "lo-shu-grid.pdf"
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    })

  const methods = content?.method.filter((m) => m.enabled) ?? []
  const day = (iso: string) => dateTime("en-IN", { dateStyle: "medium" }).format(new Date(iso))

  return (
    <div className="mx-auto w-full max-w-[90rem] pb-10">
      <h1 ref={top} tabIndex={-1} className="font-playfair text-3xl font-semibold text-stone-900 outline-none sm:text-4xl">
        {report ? (saved?.label ?? tr("Your Lo Shu Grid")) : tr("Lo Shu Grid Calculator")}
      </h1>

      {report ? (
        <div className="mt-2">
          <p className="text-stone-600">{showDate(report.result.date)}{saved && ` · ${tr("Saved on {date}", { date: day(saved.savedAt) })}`}</p>
          <div className="mt-5">
            <LoShuReport
              key={`${saved?.id}-${report.result.date}-${report.method.id}`}
              report={report}
              actions={
                <div className="no-print space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={BUTTON} onClick={() => show(null)}><ArrowLeft aria-hidden className="size-4" />{tr("New calculation")}</button>
                    <button type="button" className={BUTTON} disabled={!!busy} onClick={pdf}>{busy === "pdf" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Download aria-hidden className="size-4" />}{tr("Download PDF")}</button>
                    <button type="button" className={BUTTON} onClick={() => window.print()}><Printer aria-hidden className="size-4" />{tr("Print")}</button>
                    {saved && <button type="button" className={BUTTON} disabled={!!busy} onClick={() => calculate(saved.date, saved.method)}><RefreshCw aria-hidden className="size-4" />{tr("Recalculate with the current text")}</button>}
                    {methods.filter((m) => m.id !== report.method.id).map((m) => (
                      <button key={m.id} type="button" className={BUTTON} disabled={!!busy} onClick={() => calculate(report.result.date, m.id)}><RefreshCw aria-hidden className="size-4" /><span className="min-w-0 py-1.5 text-left">{tr("Calculation method")}: <span lang="en">{m.name}</span></span></button>
                    ))}
                  </div>
                  {saved ? (
                    <Share saved={saved} busy={!!busy} onShare={(share, withDate) => run("share", async () => { setSaved(await shareSaved(saved.id, share, withDate)); await refreshList() })} />
                  ) : signedIn ? (
                    <SaveForm busy={busy === "save"} onSave={(label) => run("save", async () => { setSaved(await saveReport({ date: report.result.date, method: report.method.id, label })); await refreshList() })} />
                  ) : status === "guest" ? (
                    <p className="text-sm text-stone-600"><Link href="/login?next=/numerology/lo-shu-grid" className="font-medium text-amber-800 underline underline-offset-2">{tr("Sign in")}</Link> {tr("to save reports. As a guest, nothing you enter is stored.")}</p>
                  ) : null}
                  <FormAlert>{error && tr(error)}</FormAlert>
                </div>
              }
            />
          </div>
        </div>
      ) : (
        <>
          <p className="mt-2 max-w-[65ch] text-stone-600">{tr("Enter your date of birth to see which numbers are present, repeated or missing in your grid, and how the tradition reads them together.")}</p>
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <form ref={form} noValidate onSubmit={submit} className="space-y-5 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
              <FormField label="Date of birth" icon={Calendar} required error={dateError} hint="Day, month and year, for example 23/06/1988.">
                {(p) => <DateInput {...p} name="date" autoComplete="bday" min={EARLIEST} max={today()} value={date} onChange={(d) => { setDate(d); setDateError(undefined) }} className={cn(CONTROL, "pl-10 pr-2")} />}
              </FormField>
              {signedIn && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => run("own", async () => {
                    const own = await ownBirthDate()
                    if (!own) throw new Error("Your account has no saved birth details yet. Please enter the date here.")
                    setDate(own)
                    setDateError(undefined)
                  })}
                  className={BUTTON}
                >
                  {busy === "own" ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <UserRound aria-hidden className="size-4" />}
                  {tr("Use my saved birth details")}
                </button>
              )}
              {methods.length > 1 && (
                <fieldset>
                  <legend className="text-sm font-medium text-stone-800">{tr("Calculation method")}</legend>
                  <div className="mt-2 space-y-2">
                    {methods.map((m, i) => (
                      <label key={m.id} className="flex cursor-pointer gap-3 rounded-xl border border-stone-200 p-3 has-[:checked]:border-amber-500 has-[:checked]:bg-amber-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500">
                        <input type="radio" name="method" value={m.id} checked={method ? method === m.id : i === 0} onChange={() => setMethod(m.id)} className="mt-1 size-4 shrink-0 accent-amber-600 outline-none" />
                        <span lang="en" className="min-w-0 text-sm"><span className="font-medium text-stone-900">{m.name}</span><span className="mt-0.5 block text-stone-600">{m.summary}</span></span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <PrimaryButton busy={busy === "calculate"} busyLabel="Calculating…">{tr("Calculate my grid")}</PrimaryButton>
              <FormAlert>{error && tr(error)}</FormAlert>
              <p className="text-[13px] text-stone-600">{tr("The grid is calculated on your device. Your date of birth is stored only if you choose to save a report.")}</p>
            </form>
            <Intro />
          </div>
          {signedIn && list && list.length > 0 && (
            <section className="mt-8" aria-labelledby="saved-title">
              <h2 id="saved-title" className="text-lg font-semibold text-stone-900">{tr("Your saved reports")}</h2>
              <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {list.map((r) => (
                  <li key={r.id} className="flex min-w-0 items-center gap-2 rounded-2xl border border-stone-200 bg-white p-3 pl-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-stone-900">{r.label}</p>
                      <p className="text-[13px] text-stone-600">{showDate(r.date)} · {day(r.savedAt)}{r.shareToken && ` · ${tr("Shared")}`}</p>
                    </div>
                    <button type="button" disabled={!!busy} onClick={() => open(r.id)} className={cn(BUTTON, "px-3")}>{busy === r.id ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <FolderOpen aria-hidden className="size-4" />}{tr("Open")}</button>
                    <button type="button" disabled={!!busy} onClick={() => remove(r)} aria-label={tr("Delete {name}", { name: r.label })} className={cn(BUTTON, "w-11 justify-center px-0")}><Trash2 aria-hidden className="size-4" /></button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

/** Shown beside the form: the empty square, and what the results mean. */
function Intro() {
  const tr = useTr()
  return (
    <div className="flex flex-col gap-6 rounded-2xl border border-stone-200 bg-amber-50/50 p-5 sm:flex-row sm:p-6 lg:flex-col xl:flex-row">
      <div aria-hidden className="lo-shu-board grid aspect-square w-40 shrink-0 grid-cols-3 gap-1.5 self-center rounded-2xl p-2 sm:self-start lg:self-center xl:self-start">
        {[4, 9, 2, 3, 5, 7, 8, 1, 6].map((n) => <span key={n} className="grid place-items-center rounded-lg border border-amber-200/25 bg-stone-800/90 font-playfair text-xl lining-nums text-amber-100">{n}</span>)}
      </div>
      <div className="min-w-0 space-y-3 text-[15px] leading-relaxed text-stone-700">
        <p>{tr("In the Lo Shu square, every row, column and diagonal adds up to 15. The digits of your birth date are placed on the matching cells, and zeros are left out.")}</p>
        <p>{tr("The Driver (Mulank) is your day of birth reduced to one digit. The Conductor (Bhagyank) is the whole date reduced to one digit.")}</p>
      </div>
    </div>
  )
}

function SaveForm({ busy, onSave }: { busy: boolean; onSave: (label: string) => void }) {
  const tr = useTr()
  const [label, setLabel] = useState("")
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (label.trim()) onSave(label.trim())
      }}
      className="flex flex-wrap items-end gap-2"
    >
      <label className="min-w-0 flex-1 basis-56 text-sm font-medium text-stone-800 sm:max-w-xs">
        {tr("Name for this report")}
        <input required maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} className="mt-1 h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base font-normal outline-none focus-visible:ring-2 focus-visible:ring-amber-500" />
      </label>
      <button type="submit" disabled={busy} className={BUTTON}>{busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Save aria-hidden className="size-4" />}{tr("Save to my account")}</button>
    </form>
  )
}

/** A link exists only after the owner asks for it, and stops working when they take it back. */
function Share({ saved, busy, onShare }: { saved: SavedReport; busy: boolean; onShare: (share: boolean, withDate: boolean) => void }) {
  const tr = useTr()
  const [withDate, setWithDate] = useState(false)
  const [copied, setCopied] = useState(false)
  if (!saved.shareToken)
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" disabled={busy} className={BUTTON} onClick={() => onShare(true, withDate)}><Link2 aria-hidden className="size-4" />{tr("Create a link to share")}</button>
        <label className="flex min-h-11 items-center gap-2 text-sm text-stone-700"><input type="checkbox" checked={withDate} onChange={(e) => setWithDate(e.target.checked)} className="size-4 accent-amber-600" />{tr("Include my date of birth")}</label>
        <p className="basis-full text-[13px] text-stone-600">{tr("Only you can see this report now. A shared report shows the grid, whose digits come from the date of birth.")}</p>
      </div>
    )
  const url = `${location.origin}/numerology/shared/${saved.shareToken}`
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
      <p className="basis-full text-sm text-stone-800">{saved.shareDate ? tr("Anyone with this link can read the report and your date of birth.") : tr("Anyone with this link can read the report. Your date of birth is not shown.")}</p>
      <input readOnly value={url} aria-label={tr("Link to the report")} onFocus={(e) => e.target.select()} className="h-11 min-w-0 flex-1 basis-60 rounded-xl border border-stone-300 bg-white px-3 text-sm text-stone-800" />
      <button type="button" className={BUTTON} onClick={() => navigator.clipboard.writeText(url).then(() => setCopied(true), () => undefined)}><span aria-live="polite">{copied ? tr("Copied") : tr("Copy link")}</span></button>
      <button type="button" disabled={busy} className={BUTTON} onClick={() => onShare(false, false)}>{tr("Stop sharing")}</button>
    </div>
  )
}
