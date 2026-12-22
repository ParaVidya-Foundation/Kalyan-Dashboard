"use client"

import { useRef, useState } from "react"
import { Bookmark, BookmarkCheck, Check, Copy, Download, Flag, Quote, Share2, X } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { cite, CITATION_STYLES, type CitationStyle, type CiteInput } from "@/lib/research/cite"
import { REPORT_REASONS } from "@/lib/research/types"
import { AreaField, Btn, Problem, SelectField, TextField, useChange, useSignIn } from "./kit"
import { btn } from "./styles"

const FRAME = "m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl border border-stone-200 bg-white p-0 shadow-xl backdrop:bg-stone-900/40"
function DialogHead({ title, close }: { title: string; close: () => void }) {
  const tr = useTr()
  return (
    <div className="flex items-center justify-between border-b border-stone-200 py-2 pl-5 pr-2">
      <h2 className="font-playfair text-lg font-semibold text-stone-900">{title}</h2>
      <button type="button" onClick={close} aria-label={tr("Close")} className="inline-flex size-11 items-center justify-center rounded-full hover:bg-stone-100"><X className="size-5" aria-hidden /></button>
    </div>
  )
}

export function CiteButton({ paper }: { paper: CiteInput }) {
  const tr = useTr()
  const ref = useRef<HTMLDialogElement>(null)
  const [style, setStyle] = useState<CitationStyle>("apa")
  const [copied, setCopied] = useState(false)
  const text = cite(style, paper)
  const file = style === "bibtex" ? "bib" : style === "ris" ? "ris" : null
  const save = () => {
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" })), download: `${paper.slug}.${file}` })
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <>
      <Btn tone="plain" onClick={() => ref.current?.showModal()}><Quote aria-hidden />{tr("Cite")}</Btn>
      <dialog ref={ref} aria-label={tr("Cite this paper")} className={FRAME}>
        <DialogHead title={tr("Cite this paper")} close={() => ref.current?.close()} />
        <div className="space-y-4 p-5">
          <div className="flex flex-wrap gap-2" role="group" aria-label={tr("Citation style")}>
            {Object.entries(CITATION_STYLES).map(([k, name]) => (
              <button key={k} type="button" aria-pressed={style === k} onClick={() => (setStyle(k as CitationStyle), setCopied(false))} className={`min-h-11 rounded-full px-4 text-sm font-medium ${style === k ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-800 hover:bg-stone-200"}`}>{name}</button>
            ))}
          </div>
          <pre tabIndex={0} className="max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-stone-50 p-4 font-inter text-sm leading-relaxed text-stone-900">{text}</pre>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}>{copied ? <Check aria-hidden /> : <Copy aria-hidden />}{copied ? tr("Copied") : tr("Copy")}</Btn>
            {file && <Btn tone="plain" onClick={save}><Download aria-hidden />{tr("Download")} .{file}</Btn>}
          </div>
          <p className="text-xs text-stone-600">{tr("Please check the citation against the rules of your journal.")}</p>
        </div>
      </dialog>
    </>
  )
}

export function BookmarkButton({ paper, on, signedIn, path }: { paper: string; on: boolean; signedIn: boolean; path: string }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const { ask, dialog } = useSignIn("Sign in to save papers", "Saved papers are kept in your account.", path)
  const set = (value: boolean) => run("bookmark", { p_paper: paper, p_on: value })
  return (
    <>
      <Btn tone="plain" busy={!!busy} aria-pressed={on} onClick={() => void (signedIn ? set(!on) : ask(() => set(true)))}>
        {on ? <BookmarkCheck className="text-amber-700" aria-hidden /> : <Bookmark aria-hidden />}{on ? tr("Saved") : tr("Save")}
      </Btn>
      {dialog}
      <Problem error={error} />
    </>
  )
}

export function ShareButton({ title }: { title: string }) {
  const tr = useTr()
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = location.origin + location.pathname
    if (navigator.share) return navigator.share({ title, url }).catch(() => {})
    await navigator.clipboard.writeText(url).then(() => setCopied(true), () => {})
  }
  return <Btn tone="plain" onClick={() => void share()}>{copied ? <Check aria-hidden /> : <Share2 aria-hidden />}{copied ? tr("Link copied") : tr("Share")}</Btn>
}

/** Copyright, privacy and impersonation can be reported without an account. */
const OPEN = ["copyright", "privacy", "impersonation"]
export function ReportButton({ type, id, signedIn, to = "/api/research/report" }: { type: "paper" | "researcher" | "post" | "project" | "blog"; id: string; signedIn: boolean; to?: string }) {
  const tr = useTr()
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle")
  const [error, setError] = useState<{ message: string } | null>(null)
  const blocked = !signedIn && reason !== "" && !OPEN.includes(reason)
  const send = async (form: HTMLFormElement) => {
    setState("busy")
    setError(null)
    const body = JSON.stringify({ ...Object.fromEntries(new FormData(form)), targetType: type, targetId: id })
    const problem = await fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body }).then(
      async (r) => (r.ok ? null : ((await r.json()) as { error: string }).error),
      () => "Couldn't reach the server. Please try again.",
    )
    setState(problem ? "idle" : "sent")
    if (problem) setError({ message: problem })
  }
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className="inline-flex min-h-11 items-center gap-2 text-sm text-stone-700 underline-offset-4 hover:underline"><Flag className="size-4" aria-hidden />{tr("Report a problem")}</button>
      <dialog ref={ref} aria-label={tr("Report a problem")} className={FRAME} onClose={() => state === "sent" && setState("idle")}>
        <DialogHead title={tr("Report a problem")} close={() => ref.current?.close()} />
        {state === "sent" ? (
          <p role="status" className="p-5 text-stone-800">{tr("Thank you. The editors will look at your report.")}</p>
        ) : (
          <form className="space-y-4 p-5" onSubmit={(e) => (e.preventDefault(), void send(e.currentTarget))}>
            <SelectField name="reason" required label={tr("What is wrong?")} value={reason} onChange={setReason} options={[["", tr("Please choose")], ...Object.entries(REPORT_REASONS).map(([k, v]): [string, string] => [k, tr(v)])]} />
            <AreaField name="details" required minLength={20} maxLength={5000} label={tr("Describe the problem")} hint={reason === "copyright" ? tr("Say which work is yours, where it appears here, and how we can check that.") : undefined} />
            {!signedIn && OPEN.includes(reason) && (
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField name="contactName" maxLength={120} autoComplete="name" label={tr("Your name")} />
                <TextField name="contactEmail" type="email" required maxLength={254} autoComplete="email" label={tr("Your e-mail address")} />
              </div>
            )}
            {blocked && <p className="text-sm text-amber-900">{tr("Please sign in to report this.")}</p>}
            <Problem error={error} />
            <button className={btn()} disabled={state === "busy" || blocked}>{tr("Send report")}</button>
          </form>
        )}
      </dialog>
    </>
  )
}
