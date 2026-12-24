"use client"

import Link from "next/link"
import { useTr } from "@/lib/i18n"
import { COLLECTIONS, KINDS, LANGUAGES, SCHOOLS, type Collection } from "@/lib/scripture/catalog"
import type { Catalogue } from "@/lib/server/scripture/store"
import { cn } from "@/lib/utils"
import { LINK, PANEL, SANSKRIT } from "./frame"

const USE = { store: "Texts may be kept here", link: "Linked only", rejected: "Not used" } as const

/** What the library has, what is missing, and where everything comes from. */
export function ScriptureLibrary({ catalogue: { works, editions, sources } }: { catalogue: Catalogue }) {
  const tr = useTr()
  const loaded = works.filter((w) => editions.some((e) => e.work === w.slug))
  const total = (chapters: number[]) => chapters.reduce((a, b) => a + b, 0)
  return (
    <div className="space-y-12">
      <header className="max-w-2xl">
        <h1 className="font-playfair text-3xl font-semibold sm:text-4xl">{tr("Scripture library")}</h1>
        <p className="mt-2 leading-relaxed text-[var(--s-muted)]">{tr("{loaded} of {total} texts can be read and asked about. The others are listed with what is missing.", { loaded: loaded.length, total: works.length })}</p>
      </header>

      {loaded.map((w) => (
        <section key={w.slug} className={cn(PANEL, "p-5 sm:p-8")}>
          <h2 className="font-playfair text-2xl font-semibold">{w.title}</h2>
          {w.titleSa && <p lang="sa" className={cn(SANSKRIT, "text-lg text-[var(--s-muted)]")}>{w.titleSa}</p>}
          <h3 className="mt-5 text-sm font-semibold">{tr("Read a chapter")}</h3>
          <ol className="mt-2 flex flex-wrap gap-2">
            {w.chapters.map((n, i) => (
              <li key={i}><Link href={`/scripture/${w.slug}/${i + 1}`} aria-label={tr("Chapter {n}", { n: i + 1 })} title={tr("{n} verses", { n })} className="grid size-11 place-items-center rounded-lg border border-[var(--s-line)] text-sm font-medium transition-colors hover:bg-[var(--s-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)]">{i + 1}</Link></li>
            ))}
          </ol>
          <h3 className="mt-6 text-sm font-semibold">{tr("Editions")}</h3>
          <ul className="mt-2 divide-y divide-[var(--s-line)]">
            {editions.filter((e) => e.work === w.slug).map((e) => (
              <li key={e.edition} className="py-4 text-sm leading-relaxed">
                <p className="font-medium">{e.title}{e.year && `, ${e.year}`}</p>
                <p className="text-[var(--s-muted)]">
                  {[tr(KINDS[e.kind]), tr(LANGUAGES[e.language]), e.school && tr(SCHOOLS[e.school]), e.author, e.translator && tr("translated by {name}", { name: e.translator })].filter(Boolean).join(" · ")}
                  {" · "}{total(w.chapters) ? tr("{n} of {total} verses", { n: e.verses, total: total(w.chapters) }) : tr("{n} verses", { n: e.verses })}
                </p>
                <p className="text-[var(--s-muted)]">{e.rights} <a href={e.sourceUrl} target="_blank" rel="noreferrer" className={LINK}>{e.source}</a></p>
                {e.numbering && <p className="text-[var(--s-muted)]">{e.numbering}</p>}
              </li>
            ))}
          </ul>
          {w.gap && <p className="mt-2 text-sm text-[var(--s-muted)]">{tr("Missing:")} {w.gap}</p>}
        </section>
      ))}

      <section>
        <h2 className="font-playfair text-2xl font-semibold">{tr("Not here yet")}</h2>
        <div className="mt-4 grid gap-x-10 gap-y-8 md:grid-cols-2">
          {(Object.keys(COLLECTIONS) as Collection[]).map((c) => {
            const missing = works.filter((w) => w.collection === c && !loaded.includes(w))
            if (!missing.length) return null
            return (
              <div key={c}>
                <h3 className="font-semibold">{tr(COLLECTIONS[c])}</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {missing.map((w) => <li key={w.slug}><span className="font-medium">{w.title}</span> <span className="text-[var(--s-muted)]">{w.gap}</span></li>)}
                </ul>
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h2 className="font-playfair text-2xl font-semibold">{tr("Sources and licences")}</h2>
        <ul className="mt-4 divide-y divide-[var(--s-line)]">
          {sources.map((s) => (
            <li key={s.key} className="py-4 text-sm leading-relaxed">
              <p className="font-medium"><a href={s.url} target="_blank" rel="noreferrer" className={LINK}>{s.name}</a> <span className="font-normal text-[var(--s-muted)]">· {tr(USE[s.use])}</span></p>
              <p className="text-[var(--s-muted)]">{s.licenceUrl ? <a href={s.licenceUrl} target="_blank" rel="noreferrer" className={LINK}>{s.licence}</a> : s.licence}. {s.note}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
