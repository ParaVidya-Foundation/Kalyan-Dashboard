"use client"

import Link from "next/link"
import { ArrowRight, LibraryBig } from "lucide-react"
import { CATEGORIES } from "@/lib/library/categories"
import { useTr } from "@/lib/i18n"
import { CATEGORY_ICON } from "./category-icons"
import { Term } from "./term"

const FEATURED = ["grahas", "rashis", "bhavas", "nakshatras", "yogas", "dashas", "vargas", "panchang", "matching"] as const

/** The Education page's way into the knowledge library. Loads no entry text until a term is used. */
export function LibraryTeaser() {
  const tr = useTr()
  return (
    <section aria-labelledby="library-teaser" className="relative mx-auto mt-10 w-[95%] max-w-7xl overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-6 sm:p-10">
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 size-72 rounded-full bg-amber-200/30 blur-3xl" />
      <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="flex items-center gap-2 text-sm font-medium text-amber-800"><LibraryBig className="size-4" aria-hidden /> {tr("Knowledge Library")}</p>
          <h2 id="library-teaser" className="mt-2 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">{tr("Every Jyotisha term, explained and sourced")}</h2>
          <p className="mt-2 text-[15px] leading-7 text-stone-600">
            {tr("From")} <Term slug="lagna" /> {tr("and")} <Term slug="nakshatra">nakshatras</Term> {tr("to")} <Term slug="shadbala" /> {tr("and")} <Term slug="chara-karaka">chara karakas</Term>.{" "}
            {tr("Point at or tap a term for a quick explanation; open it for the full entry with its Sanskrit origin, practice and classical references.")}
          </p>
        </div>
        <Link href="/education/library" className="group inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-xl bg-stone-900 px-5 text-sm font-semibold text-white shadow-lg shadow-stone-900/15 transition-all hover:bg-stone-800 active:scale-[0.98] md:self-auto">
          {tr("Open the library")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
        </Link>
      </div>
      <ul className="relative mt-6 flex flex-wrap gap-2">
        {FEATURED.map((id) => {
          const c = CATEGORIES.find((x) => x.id === id)!
          const Icon = CATEGORY_ICON[id]
          return (
            <li key={id}>
              <Link href={`/education/library?cat=${id}`} className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm text-stone-700 transition-all hover:-translate-y-0.5 hover:border-amber-300 hover:text-amber-900 hover:shadow-sm">
                <Icon className="size-3.5 text-amber-600" aria-hidden /> {tr(c.label)}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
