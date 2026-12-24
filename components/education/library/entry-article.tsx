"use client"

import Link from "next/link"
import { useEffect, useState, type ReactNode } from "react"
import { m as motion, useScroll, useSpring } from "framer-motion"
import { ArrowLeft, ArrowRight, Bookmark, BookmarkCheck, Calculator, Check, Languages, Link2, Pencil, TriangleAlert } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { useEntryText } from "./library-ctx"
import { CATEGORY_ICON } from "./category-icons"
import { backlinks, categoryById, sourceById, type Entry } from "@/lib/library"
import { useLibraryStore } from "@/lib/library/store"
import { useAuth } from "@/components/auth/auth-provider"
import { cn } from "@/lib/utils"
import { useLibrary } from "./library-context"
import { RichText } from "./rich-text"
import { KindBadge, LevelBadge, StatusBadge } from "./badges"
import { entryHref, Term } from "./term"

function Section({ id, title, children, tone }: { id: string; title: string; children: ReactNode; tone?: "caution" }) {
  return (
    <motion.section
      aria-labelledby={id}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
      className={cn("mt-9 scroll-mt-32", tone === "caution" && "rounded-2xl border border-amber-300 bg-amber-50/70 p-4 sm:p-5")}
    >
      <h2 id={id} className={cn("flex items-center gap-2 text-lg font-semibold text-stone-900", tone === "caution" && "text-amber-900")}>
        {tone === "caution" && <TriangleAlert className="size-5" aria-hidden />}
        {title}
      </h2>
      <div className="mt-2.5 space-y-3 text-[15.5px] leading-[1.8] text-stone-700">{children}</div>
    </motion.section>
  )
}

/** A thin bar under the site header that fills as the reader scrolls. */
function ReadingProgress() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 200, damping: 30, restDelta: 0.001 })
  return <motion.div aria-hidden style={{ scaleX }} className="fixed inset-x-0 top-14 z-40 h-0.5 origin-left bg-gradient-to-r from-amber-400 to-orange-500 md:top-16" />
}

/** "On this page": the sections, with the one being read highlighted. */
function Contents({ items }: { items: [string, string][] }) {
  const tr = useTr()
  const [active, setActive] = useState<string | undefined>(items[0]?.[0])
  const ids = items.map(([id]) => id).join(",")
  useEffect(() => {
    const seen = new IntersectionObserver(
      (es) => {
        const top = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
        if (top) setActive(top.target.getAttribute("aria-labelledby") ?? undefined)
      },
      { rootMargin: "-20% 0px -65% 0px" },
    )
    for (const id of ids.split(",")) {
      const el = document.querySelector(`[aria-labelledby="${id}"]`)
      if (el) seen.observe(el)
    }
    return () => seen.disconnect()
  }, [ids])
  return (
    <nav aria-label={tr("On this page")} className="sticky top-24">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-400">{tr("On this page")}</p>
      <ul className="mt-2 space-y-0.5 border-l border-stone-200">
        {items.map(([id, label]) => (
          <li key={id}>
            <a href={`#${id}`} className={cn("-ml-px block border-l-2 py-1 pl-3 text-sm transition-colors", active === id ? "border-amber-500 font-medium text-amber-900" : "border-transparent text-stone-500 hover:text-stone-800")}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** Shown to admins only; the editor page itself checks the `library.manage` permission. */
function EditLink({ slug }: { slug: string }) {
  const { user } = useAuth()
  const tr = useTr()
  if (!user?.roles.some((r) => r === "admin" || r === "super_admin")) return null
  return (
    <Link href={`/education/library/admin?slug=${slug}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 hover:bg-stone-50">
      <Pencil className="size-4" aria-hidden /> {tr("Edit")}
    </Link>
  )
}

/** A full library entry. `preview` hides reader actions (used by the editor). */
export function EntryArticle({ entry, preview = false }: { entry: Entry; preview?: boolean }) {
  const lib = useLibrary()
  const tr = useTr()
  const text = useEntryText(entry)
  const bookmarked = useLibraryStore((s) => s.bookmarks.includes(entry.slug))
  const toggleBookmark = useLibraryStore((s) => s.toggleBookmark)
  const addRecent = useLibraryStore((s) => s.addRecent)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!preview) addRecent(entry.slug)
  }, [entry.slug, preview, addRecent])

  const category = categoryById(entry.category)
  const sameCategory = lib.entries.filter((e) => e.category === entry.category)
  const at = sameCategory.findIndex((e) => e.slug === entry.slug)
  const prev = at > 0 ? sameCategory[at - 1] : null
  const next = at >= 0 && at < sameCategory.length - 1 ? sameCategory[at + 1] : null
  const related = entry.related.filter((s) => lib.bySlug.has(s))
  const linkedFrom = preview ? [] : backlinks(entry.slug, lib).filter((e) => !entry.related.includes(e.slug)).slice(0, 24)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${entryHref(entry.slug)}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard refused: nothing to do */
    }
  }

  const Icon = CATEGORY_ICON[entry.category]
  const cautionTitle = entry.status === "uncertain" ? tr("Uncertain or disputed") : tr("Keep in mind")
  const contents: [string, string][] = [
    ["meaning", tr("Meaning")],
    ...(entry.facts.length ? ([["facts", tr("At a glance")]] as [string, string][]) : []),
    ...(entry.etymology ? ([["etymology", tr("Sanskrit origin")]] as [string, string][]) : []),
    ...(entry.derivation ? ([["derivation", tr("Derivation and calculation")]] as [string, string][]) : []),
    ...(entry.rules.length ? ([["rules", tr("Rules and conditions")]] as [string, string][]) : []),
    ...(entry.application ? ([["application", tr("In practice")]] as [string, string][]) : []),
    ...(entry.examples.length ? ([["examples", entry.examples.length > 1 ? tr("Examples") : tr("Example")]] as [string, string][]) : []),
    ...(entry.schools.length ? ([["schools", tr("How the schools differ")]] as [string, string][]) : []),
    ...(entry.traditions ? ([["traditions", tr("Traditions and interpretations")]] as [string, string][]) : []),
    ...(entry.caution ? ([["caution", cautionTitle]] as [string, string][]) : []),
    ...(related.length ? ([["related", tr("Related terms")]] as [string, string][]) : []),
    ["sources", tr("Sources")],
  ]

  return (
    <div className={cn(!preview && "xl:grid xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-10")}>
      {!preview && <ReadingProgress />}
      <article className="mx-auto w-full max-w-3xl" data-entry={entry.slug}>
        {!preview && (
          <nav aria-label={tr("Breadcrumb")} className="flex flex-wrap items-center gap-1.5 text-sm text-stone-500">
            <Link href="/education" className="hover:text-stone-800">{tr("Education")}</Link>
            <span aria-hidden>/</span>
            <Link href="/education/library" className="hover:text-stone-800">{tr("Library")}</Link>
            <span aria-hidden>/</span>
            <Link href={`/education/library?cat=${entry.category}`} className="hover:text-stone-800">{tr(category.label)}</Link>
          </nav>
        )}

        <motion.header initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }} className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/education/library?cat=${entry.category}`} className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-200">
              <Icon className="size-3.5" aria-hidden /> {tr(category.label)}
            </Link>
            <LevelBadge level={entry.level} />
            <StatusBadge status={entry.status} />
          </div>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-stone-900 sm:text-[2.5rem] sm:leading-tight">{entry.term}</h1>
          {(entry.devanagari || entry.iast || text.english) && (
            <p className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-stone-600">
              {entry.devanagari && <span lang="sa" className="text-xl text-stone-800">{entry.devanagari}</span>}
              {entry.iast && <span lang="sa-Latn" className="italic">{entry.iast}</span>}
              {text.english && <span>“{text.english}”</span>}
            </p>
          )}
          <p className="mt-5 rounded-2xl border border-amber-200/70 bg-gradient-to-br from-amber-50/80 to-white px-4 py-3.5 text-[15.5px] leading-7 text-stone-800 shadow-[0_1px_2px_rgba(120,53,15,0.05)]">{text.short}</p>

          {!preview && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => toggleBookmark(entry.slug)}
                aria-pressed={bookmarked}
                className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-all active:scale-[0.97]", bookmarked ? "border-amber-400 bg-amber-50 text-amber-900" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50")}
              >
                <motion.span key={String(bookmarked)} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
                  {bookmarked ? <BookmarkCheck className="size-4" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
                </motion.span>
                {bookmarked ? tr("Bookmarked") : tr("Bookmark")}
              </button>
              <button type="button" onClick={copy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 transition-all hover:bg-stone-50 active:scale-[0.97]">
                {copied ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
                {copied ? tr("Link copied") : tr("Copy link")}
              </button>
              {entry.tool && (
                <Link href={entry.tool} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-700 transition-all hover:bg-stone-50 active:scale-[0.97]">
                  <Calculator className="size-4" aria-hidden /> {tr("See it in your chart")}
                </Link>
              )}
              <EditLink slug={entry.slug} />
            </div>
          )}
          {!preview && text.translated && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
              <Languages className="size-3.5" aria-hidden /> {tr("The summary is translated; the full entry below is in English.")}
            </p>
          )}
        </motion.header>

        <Section id="meaning" title={tr("Meaning")}>
          <RichText text={entry.meaning} self={entry.slug} />
        </Section>

        {entry.facts.length > 0 && (
          <Section id="facts" title={tr("At a glance")}>
            <dl className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white text-sm">
              {entry.facts.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-3 px-4 py-2.5 transition-colors hover:bg-amber-50/40 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
                  <dt className="font-medium text-stone-500">{k}</dt>
                  <dd className="break-words text-stone-800">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>
        )}

        {entry.etymology && (
          <Section id="etymology" title={tr("Sanskrit origin")}>
            <RichText text={entry.etymology} self={entry.slug} />
          </Section>
        )}
        {entry.derivation && (
          <Section id="derivation" title={tr("Derivation and calculation")}>
            <RichText text={entry.derivation} self={entry.slug} />
          </Section>
        )}
        {entry.rules.length > 0 && (
          <Section id="rules" title={tr("Rules and conditions")}>
            <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-amber-600">
              {entry.rules.map((x, i) => (
                <li key={i} className="pl-1">
                  <RichText text={x} self={entry.slug} className="inline" />
                </li>
              ))}
            </ol>
          </Section>
        )}
        {entry.application && (
          <Section id="application" title={tr("In practice")}>
            <RichText text={entry.application} self={entry.slug} />
          </Section>
        )}
        {entry.examples.length > 0 && (
          <Section id="examples" title={entry.examples.length > 1 ? tr("Examples") : tr("Example")}>
            <ul className="list-disc space-y-2 pl-5 marker:text-amber-500">
              {entry.examples.map((x, i) => (
                <li key={i}>
                  <RichText text={x} self={entry.slug} className="inline" />
                </li>
              ))}
            </ul>
            <p className="text-xs text-stone-500">{tr("Examples use illustrative positions, not any real person's chart.")}</p>
          </Section>
        )}
        {entry.schools.length > 0 && (
          <Section id="schools" title={tr("How the schools differ")}>
            <dl className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white text-[15px]">
              {entry.schools.map((s) => (
                <div key={s.school} className="gap-4 px-4 py-3 sm:grid sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
                  <dt className="font-semibold text-stone-900">{s.school}</dt>
                  <dd className="mt-1 text-stone-700 sm:mt-0">
                    <RichText text={s.view} self={entry.slug} className="inline" />
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
        {entry.traditions && (
          <Section id="traditions" title={tr("Traditions and interpretations")}>
            <RichText text={entry.traditions} self={entry.slug} />
          </Section>
        )}
        {entry.caution && (
          <Section id="caution" title={cautionTitle} tone="caution">
            <RichText text={entry.caution} self={entry.slug} />
          </Section>
        )}

        {related.length > 0 && (
          <Section id="related" title={tr("Related terms")}>
            <ul className="flex flex-wrap gap-2">
              {related.map((s) => (
                <li key={s} className="rounded-full border border-stone-200 bg-white px-3 py-1 text-sm transition-colors hover:border-amber-300">
                  <Term slug={s} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section id="sources" title={tr("Sources")}>
          <ol className="space-y-3">
            {entry.references.map((r, i) => {
              const src = sourceById(r.source)
              return (
                <li key={i} className="rounded-2xl border border-stone-200 bg-white p-3.5 text-sm text-stone-700">
                  <div className="flex flex-wrap items-center gap-2">
                    <KindBadge kind={r.kind} />
                    <cite className="font-semibold not-italic text-stone-900">{src?.title ?? r.source}</cite>
                    {src && <span className="text-stone-500">· {src.author}{src.period ? `, ${src.period}` : ""}</span>}
                  </div>
                  {(r.chapter || r.verse) && (
                    <p className="mt-1.5">
                      {[r.chapter, r.verse && `${/[–,]/.test(r.verse) ? "verses" : "verse"} ${r.verse}`].filter(Boolean).join(", ")}
                      {!r.checked && <span className="ml-2 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] text-stone-600" title={tr("This chapter or verse number has not yet been compared with a copy of the edition named below.")}>{tr("locator not yet checked")}</span>}
                    </p>
                  )}
                  {r.note && <p className="mt-1.5">{r.note}</p>}
                  {src?.edition && (r.chapter || r.verse) && <p className="mt-1.5 text-xs text-stone-500">{tr("Edition")}: {src.edition}</p>}
                </li>
              )
            })}
          </ol>
          <p className="text-xs leading-5 text-stone-500">
            {tr("Notes summarise the sources in our own words. Chapter numbers differ between editions of the classical texts; where a number is marked “not yet checked”, treat it as a pointer to the topic, not a verified citation.")}
          </p>
        </Section>

        {linkedFrom.length > 0 && (
          <section aria-labelledby="linked-from" className="mt-9">
            <h2 id="linked-from" className="text-lg font-semibold text-stone-900">{tr("Mentioned in")}</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {linkedFrom.map((e) => (
                <li key={e.slug}>
                  <Link href={entryHref(e.slug)} className="inline-flex rounded-full border border-stone-200 bg-white px-3 py-1 text-sm text-stone-700 transition-colors hover:border-amber-300 hover:text-amber-900">
                    {e.term}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!preview && (prev || next) && (
          <nav aria-label={tr("More in {topic}", { topic: tr(category.label) })} className="mt-12 grid grid-cols-2 gap-3 border-t border-stone-200 pt-6">
            {prev ? (
              <Link href={entryHref(prev.slug)} className="group rounded-2xl border border-stone-200 bg-white p-3.5 transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md">
                <span className="flex items-center gap-1 text-xs text-stone-500"><ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden /> {tr("Previous")}</span>
                <span className="mt-0.5 block truncate font-medium text-stone-800 group-hover:text-amber-900">{prev.term}</span>
              </Link>
            ) : <span />}
            {next ? (
              <Link href={entryHref(next.slug)} className="group rounded-2xl border border-stone-200 bg-white p-3.5 text-right transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md">
                <span className="flex items-center justify-end gap-1 text-xs text-stone-500">{tr("Next")} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden /></span>
                <span className="mt-0.5 block truncate font-medium text-stone-800 group-hover:text-amber-900">{next.term}</span>
              </Link>
            ) : <span />}
          </nav>
        )}
      </article>
      {!preview && (
        <aside className="hidden xl:block">
          <Contents items={contents} />
        </aside>
      )}
    </div>
  )
}
