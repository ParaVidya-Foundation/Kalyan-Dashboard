"use client"

import { useId, useRef, useState } from "react"
import Link from "next/link"
import { Bookmark, BookmarkCheck, Check, Copy } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { KINDS, SCHOOLS } from "@/lib/scripture/catalog"
import { chapterPath } from "@/lib/scripture/refs"
import type { AnswerPart, ScriptureAnswer } from "@/lib/scripture/types"
import { scriptureService } from "@/lib/services/scripture-service"
import { cn } from "@/lib/utils"
import { BUTTON, FOCUS, LINK, PANEL, SANSKRIT } from "./frame"
import { Credit, Label, VerseCard } from "./verse-card"

const ROLE: Record<AnswerPart["role"], string> = { explanation: "AI explanation", school: "What one school teaches", comparison: "How the schools compare" }

/** One answer: the explanation, what it rests on, and the verses, each clearly labelled for what it is. */
export function AnswerView({ answer: a, saved: startSaved, onAsk }: { answer: ScriptureAnswer; saved: boolean; onAsk?: (question: string) => void }) {
  const tr = useTr()
  const id = useId()
  const sources = useRef<HTMLDetailsElement>(null)
  const show = (n: number) => {
    if (sources.current) sources.current.open = true
    document.getElementById(`${id}q${n}`)?.focus()
  }
  return (
    <div className="space-y-4">
      {a.message && <p>{tr(a.message)}</p>}
      {!!a.parts.length && (
        <div className="space-y-4">
          {a.parts.map((part, i) => (
            <section key={i}>
              <p className="text-xs font-semibold text-[var(--s-accent)]">{part.school ? tr("{school}, explained by AI", { school: tr(SCHOOLS[part.school]) }) : tr(ROLE[part.role])}</p>
              <p className="mt-1 whitespace-pre-line leading-relaxed">
                {part.text}{" "}
                {part.quotes.map((n) => (
                  <button key={n} type="button" onClick={() => show(n)} aria-label={tr("Show source {n}", { n })} className={cn("mx-0.5 inline-grid min-h-6 min-w-6 place-items-center rounded-md bg-[var(--s-soft)] px-1.5 align-baseline text-xs font-semibold text-[var(--s-accent)]", FOCUS)}>{n}</button>
                ))}
              </p>
            </section>
          ))}
        </div>
      )}
      {(!!a.silent.length || a.missing) && (
        <div className="space-y-1 px-1 text-sm text-[var(--s-muted)]">
          {!!a.silent.length && <p>{tr("The library has nothing here from: {schools}.", { schools: a.silent.map((s) => tr(SCHOOLS[s])).join(", ") })}</p>}
          {a.missing && <p>{tr("Not covered by these texts:")} {a.missing}</p>}
        </div>
      )}
      {!!a.quotes.length && (
        <details ref={sources} className={cn(PANEL, "group")}>
          <summary className={cn("flex min-h-12 cursor-pointer items-center rounded-2xl px-5 text-sm font-semibold", FOCUS)}>{tr("Sources, word for word ({n})", { n: a.quotes.length })}</summary>
          <ol className="space-y-5 px-5 pb-6">
            {a.quotes.map((q) => (
              <li key={q.n} id={`${id}q${q.n}`} tabIndex={-1} className={cn("rounded-lg", FOCUS)}>
                <p className="text-sm font-medium">
                  {q.n}. <Link href={chapterPath(q.work, q.verse)} className={LINK}>{q.workTitle} {q.address}</Link>
                  <span className="font-normal text-[var(--s-muted)]"> · {tr(KINDS[q.from.kind])}{q.from.school && `, ${tr(SCHOOLS[q.from.school])}`}</span>
                </p>
                <blockquote lang={q.from.language} className={cn("mt-1 leading-relaxed", q.from.language === "sa" && SANSKRIT)}>“{q.text}”</blockquote>
                <p className="mt-1"><Credit from={q.from} page={q.page} /></p>
              </li>
            ))}
          </ol>
        </details>
      )}
      {!!a.verses.length && (
        // At most two, unless the person asked for more by number.
        <details open={!a.parts.length || a.verses.length <= 2} className={PANEL}>
          <summary className={cn("flex min-h-12 cursor-pointer items-center rounded-2xl px-5 text-sm font-semibold", FOCUS)}>{tr("Verses in full ({n})", { n: a.verses.length })}</summary>
          <div className="space-y-3 px-3 pb-3">{a.verses.map((v) => <VerseCard key={`${v.work}${v.verse}`} verse={v} />)}</div>
        </details>
      )}
      <Actions answer={a} startSaved={startSaved} />
      {onAsk && !!a.followUps.length && (
        <div>
          <Label>Ask next</Label>
          <ul className="mt-2 flex flex-wrap gap-2">
            {a.followUps.map((q) => <li key={q}><button type="button" onClick={() => onAsk(q)} className={cn(BUTTON, "py-2 text-left")}>{q}</button></li>)}
          </ul>
        </div>
      )}
    </div>
  )
}

function Actions({ answer: a, startSaved }: { answer: ScriptureAnswer; startSaved: boolean }) {
  const tr = useTr()
  const [saved, setSaved] = useState(startSaved)
  const [note, setNote] = useState("")
  const [copied, setCopied] = useState(false)
  if (a.status !== "answered" && a.status !== "verses_only") return null
  const keep = async () => {
    setNote("")
    try {
      setSaved((await scriptureService.keep(a.messageId!, !saved)).saved)
    } catch {
      setNote("The answer couldn't be saved. Please try again.")
    }
  }
  const copy = async () => {
    const lines = [
      ...a.parts.map((p) => `${p.text} ${p.quotes.map((n) => `[${n}]`).join("")}`),
      ...a.verses.map((v) => [`${v.workTitle} ${v.verse}`, v.sanskrit, ...v.translations.map((t) => `${t.text} (${[t.from.translator, t.from.year].filter(Boolean).join(", ")})`)].filter(Boolean).join("\n")),
      ...a.quotes.map((q) => `[${q.n}] ${q.workTitle} ${q.address}, ${[q.from.author, q.from.translator, q.from.year].filter(Boolean).join(", ")}: “${q.text}”`),
    ]
    try {
      await navigator.clipboard.writeText(lines.join("\n\n"))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setNote("Copying didn't work in this browser.")
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {a.messageId !== null && (
        <button type="button" onClick={() => void keep()} aria-pressed={saved} className={BUTTON}>
          {saved ? <BookmarkCheck aria-hidden /> : <Bookmark aria-hidden />}
          {tr(saved ? "Saved" : "Save answer")}
        </button>
      )}
      <button type="button" onClick={() => void copy()} className={BUTTON}>
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
        {tr(copied ? "Copied" : "Copy with sources")}
      </button>
      <span role="status" className="text-sm text-[var(--s-muted)]">{tr(note)}</span>
    </div>
  )
}
