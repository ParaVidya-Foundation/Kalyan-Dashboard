"use client"

import { useState } from "react"
import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { LANGUAGES, SCHOOLS } from "@/lib/scripture/catalog"
import { chapterPath } from "@/lib/scripture/refs"
import type { Attribution, VerseCard as Verse } from "@/lib/scripture/types"
import { scriptureService, type Commentary } from "@/lib/services/scripture-service"
import { cn } from "@/lib/utils"
import { BUTTON, FOCUS, LINK, PANEL, SANSKRIT } from "./frame"

/** Who wrote a text and where it was taken from. */
export function Credit({ from, page }: { from: Attribution; page?: string | null }) {
  const tr = useTr()
  const people = [from.author, from.translator && (from.author ? tr("translated by {name}", { name: from.translator }) : from.translator)].filter(Boolean).join(", ")
  return (
    <span className="text-xs text-[var(--s-muted)]">
      {[people, from.title !== people && from.title, from.year, page && tr("p. {page}", { page })].filter(Boolean).join(", ")}
      {" · "}
      <a href={from.sourceUrl} target="_blank" rel="noreferrer" className={LINK} title={from.licence}>{from.source}</a>
    </span>
  )
}

export function Label({ children, className }: { children: string; className?: string }) {
  const tr = useTr()
  return <p className={cn("text-xs font-semibold text-[var(--s-accent)]", className)}>{tr(children)}</p>
}

/** A verse as the library has it: the original, its letters in roman, its translations, and commentaries on request. */
export function VerseCard({ verse: v, heading: Heading = "h3", linked = true }: { verse: Verse; heading?: "h2" | "h3"; linked?: boolean }) {
  const title = `${v.workTitle} ${v.verse}`
  return (
    <article id={linked ? undefined : `v${v.verse.replace(/\./g, "-")}`} className={cn(PANEL, "scroll-mt-28 p-5 target:ring-2 target:ring-[var(--s-accent)] sm:p-7")}>
      <Heading className="text-sm font-semibold">{linked ? <Link href={chapterPath(v.work, v.verse)} className={LINK}>{title}</Link> : title}</Heading>
      {v.sanskrit && (
        <div className="mt-4">
          <Label>Original scripture</Label>
          <p lang="sa" className={cn(SANSKRIT, "mt-1 text-xl text-[var(--s-ink)] sm:text-2xl")}>{v.sanskrit}</p>
          {v.roman && <p lang="sa-Latn" className="mt-2 whitespace-pre-line text-sm italic leading-relaxed text-[var(--s-muted)]">{v.roman}</p>}
          {v.textFrom && <p className="mt-1"><Credit from={v.textFrom} /></p>}
        </div>
      )}
      {v.translations.map((t) => (
        <div key={t.from.edition} className="mt-5">
          <Label>Translation</Label>
          <p lang={t.from.language} className="mt-1 whitespace-pre-line leading-relaxed">{t.text}</p>
          <p className="mt-1"><Credit from={t.from} /></p>
        </div>
      ))}
      {v.aiHindi && (
        <div className="mt-5 rounded-xl border border-dashed border-[var(--s-line)] bg-[var(--s-soft)] p-4">
          <Label>AI translation, not from a book</Label>
          <p lang="hi" className="mt-1 leading-relaxed [font-family:var(--font-indic),sans-serif]">{v.aiHindi}</p>
        </div>
      )}
      {!!v.related.length && (
        <div className="mt-5 text-sm">
          <Label>Similar verses elsewhere</Label>
          <ul className="mt-1 space-y-1 text-[var(--s-muted)]">
            {v.related.map((r) => <li key={`${r.work}${r.verse}`}>{r.workTitle} {r.verse}: {r.basis}</li>)}
          </ul>
        </div>
      )}
      <Commentaries work={v.work} verse={v.verse} />
    </article>
  )
}

function Commentaries({ work, verse }: { work: string; verse: string }) {
  const tr = useTr()
  const [open, setOpen] = useState(false)
  const [list, setList] = useState<Commentary[] | null>(null)
  const [failed, setFailed] = useState(false)
  const load = () => {
    setFailed(false)
    scriptureService.commentaries(work, verse).then(setList, () => setFailed(true))
  }
  return (
    <div className="mt-5 border-t border-[var(--s-line)] pt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          if (!open && !list) load()
        }}
        className={cn("flex min-h-11 items-center gap-2 rounded text-sm font-medium text-[var(--s-accent)]", FOCUS)}
      >
        <ChevronDown aria-hidden className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
        {tr("Commentaries")}
      </button>
      {open && (
        <div aria-live="polite" className="space-y-6 pb-2 pt-1">
          {failed ? (
            <p className="text-sm">
              {tr("The commentaries are unavailable right now. Please try again.")} <button type="button" onClick={load} className={cn(BUTTON, "ml-2")}>{tr("Try again")}</button>
            </p>
          ) : !list ? (
            <p className="text-sm text-[var(--s-muted)]">{tr("Loading…")}</p>
          ) : !list.length ? (
            <p className="text-sm text-[var(--s-muted)]">{tr("The library has no commentary on this verse yet.")}</p>
          ) : (
            list.map((c) => (
              <section key={`${c.from.edition}${c.address}`}>
                <h4 className="text-sm font-semibold">
                  {c.from.author}
                  {c.from.school && <span className="font-normal text-[var(--s-muted)]"> · {tr(SCHOOLS[c.from.school])}</span>}
                  <span className="font-normal text-[var(--s-muted)]"> · {tr(LANGUAGES[c.from.language])} · {tr("on {verse}", { verse: c.address })}</span>
                </h4>
                <p lang={c.from.language} className={cn("mt-2 max-h-96 overflow-y-auto whitespace-pre-line rounded-lg bg-[var(--s-soft)] p-4 text-[15px] leading-relaxed", c.from.language === "sa" && SANSKRIT)} tabIndex={0}>{c.text}</p>
                <p className="mt-1"><Credit from={c.from} page={c.page} /></p>
              </section>
            ))
          )}
        </div>
      )}
    </div>
  )
}
