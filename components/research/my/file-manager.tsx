"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { FileUp } from "lucide-react"
import { Btn, Pill, Problem, Section, TextField, When } from "@/components/research/library/kit"
import { Reader } from "@/components/research/library/reader"
import { INPUT } from "@/components/research/library/styles"
import { useTr } from "@/lib/i18n"
import { change } from "@/lib/research/actions"
import type { Submission } from "@/lib/research/types"

const PART = 3 * 1024 * 1024
type Step = { status: string; pages: number | null; done: number; error: string | null }

async function send(url: string, init: RequestInit): Promise<Step> {
  const response = await fetch(url, init).catch(() => null)
  if (!response) throw new Error("The connection was lost. Please try again.")
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? "The upload failed. Please try again.")
  return body
}

/** Uploads a PDF in parts, then asks the server to prepare its pages until that is finished. */
export async function uploadPaper(paper: string, file: File, note: string | null, say: (text: string) => void) {
  const started = await change("upload", { p_paper: paper, p_note: note })
  if (!started.ok) throw new Error(started.message)
  const url = `/api/research/versions/${started.data}`
  const parts = Math.max(1, Math.ceil(file.size / PART))
  for (let i = 0; i < parts; i++) {
    say(`Uploading… ${Math.round((i / parts) * 100)}%`)
    await send(`${url}?part=${i}`, { method: "PUT", body: file.slice(i * PART, (i + 1) * PART) })
  }
  say("Checking the file…")
  const post = (body: object) => send(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
  let step = await post({ action: "finish", parts })
  while (step.status === "processing") {
    say(`Preparing page ${step.done} of ${step.pages}…`)
    step = await post({ action: "process" })
  }
  if (step.status !== "ready") throw new Error(step.error ?? "This file couldn't be used.")
}

export function FileManager({ s, canUpload, canSupplement }: { s: Submission; canUpload: boolean; canSupplement: boolean }) {
  const tr = useTr()
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const extra = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState("")
  const [title, setTitle] = useState("")
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<{ message: string } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const work = async (job: () => Promise<unknown>) => {
    setError(null)
    setProgress("Starting…")
    await job().catch((e: Error) => setError({ message: e.message }))
    setProgress(null)
    router.refresh()
  }
  const upload = () => {
    const file = input.current?.files?.[0]
    if (!file) return setError({ message: "Please choose a PDF first." })
    if (file.size > s.maxFileMb * 1024 * 1024) return setError({ message: tr("The PDF can have up to {n} MB.", { n: s.maxFileMb }) })
    void work(() => uploadPaper(s.id, file, note || null, setProgress).then(() => setNote("")))
  }
  const addExtra = () => {
    const file = extra.current?.files?.[0]
    if (!file || !title.trim()) return setError({ message: "Please choose a file and give it a title." })
    void work(() => send(`/api/research/papers/${s.id}/supplements?title=${encodeURIComponent(title)}&name=${encodeURIComponent(file.name)}`, { method: "POST", body: file }).then(() => setTitle("")))
  }
  const current = s.versions.find((v) => v.id === s.currentVersion)
  return (
    <Section title="Files" id="files">
      <div className="space-y-6">
        {s.versions.length > 0 && (
          <ul className="divide-y divide-stone-200">
            {s.versions.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium text-stone-900">{v.no ? tr("Version {n}", { n: v.no }) : v.note || "PDF"} <span className="font-normal text-stone-600"><When at={v.createdAt} time /></span></p>
                  {v.error && <p className="text-red-800">{tr(v.error)}</p>}
                  {v.pages && v.status === "ready" && <p className="text-stone-600">{tr(v.pages === 1 ? "{n} page" : "{n} pages", { n: v.pages })}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {v.id === s.currentVersion && <Pill>{tr("Current")}</Pill>}
                  {v.status === "ready" ? <Btn tone="plain" onClick={() => setOpen(open === v.id ? null : v.id)}>{tr(open === v.id ? "Close" : "Preview")}</Btn> : <Pill>{tr(v.status === "failed" ? "Not usable" : "Not finished")}</Pill>}
                </div>
              </li>
            ))}
          </ul>
        )}
        {open && <Reader key={open} paper={s.id} version={open} pages={s.versions.find((v) => v.id === open)?.pages ?? 1} title={s.title} path="" signedIn />}
        {canUpload && (
          <div className="space-y-4 rounded-xl bg-stone-50 p-4">
            <label className="block text-sm font-medium text-stone-800">{tr(current ? "Upload a new PDF" : "Upload the PDF")}
              <input ref={input} type="file" accept="application/pdf,.pdf" className={`${INPUT} mt-1.5`} disabled={!!progress} />
            </label>
            <p className="text-xs text-stone-600">{tr("Up to {mb} MB and {pages} pages, without a password, scripts or attached files. Readers see pictures of the pages; they get the PDF itself only if your licence allows it.", { mb: s.maxFileMb, pages: s.maxPages })}</p>
            {current && <TextField label="What changed?" value={note} onChange={setNote} maxLength={1000} hint={s.status === "published" ? "Shown with the new version. An administrator publishes it; until then the current version stays online." : undefined} />}
            <Btn busy={!!progress} onClick={upload}><FileUp aria-hidden />{tr("Upload")}</Btn>
          </div>
        )}
        {(s.supplements.length > 0 || canSupplement) && (
          <div>
            <h3 className="text-sm font-semibold text-stone-900">{tr("Supplementary files")}</h3>
            <ul className="mt-2 divide-y divide-stone-200 text-sm">
              {s.supplements.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span className="min-w-0 break-words">{x.title} <span className="text-stone-600">({x.filename})</span></span>
                  {canSupplement && <Btn tone="plain" disabled={!!progress} onClick={() => void work(() => send(`/api/research/papers/${s.id}/supplements?supplement=${x.id}`, { method: "DELETE" }))}>{tr("Remove")}</Btn>}
                </li>
              ))}
            </ul>
            {canSupplement && (
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <TextField label="Title" value={title} onChange={setTitle} maxLength={200} className="min-w-48 flex-1" />
                <label className="text-sm font-medium text-stone-800">{tr("File")}<input ref={extra} type="file" accept=".csv,.tsv,.txt,.md,.json,.png,.jpg,.jpeg,.webp" className={`${INPUT} mt-1.5`} disabled={!!progress} /></label>
                <Btn tone="plain" busy={!!progress} onClick={addExtra}>{tr("Add")}</Btn>
                <p className="w-full text-xs text-stone-600">{tr("Tables, text and pictures up to 4 MB: csv, tsv, txt, md, json, png, jpg, webp.")}</p>
              </div>
            )}
          </div>
        )}
        {progress && <p role="status" className="text-sm font-medium text-stone-800">{tr(progress)} {tr("Please keep this page open.")}</p>}
        <Problem error={error} />
      </div>
    </Section>
  )
}
