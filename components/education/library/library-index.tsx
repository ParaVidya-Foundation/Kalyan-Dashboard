"use client"

import Link from "next/link"
import { useTr } from "@/lib/i18n"
import { useLibrary } from "./library-context"
import { entryHref } from "./term"

/**
 * The library as plain links. The browser reads its filters from the address, which is only known
 * on the reader's device, so this is what the page's HTML holds until it takes over.
 */
export function LibraryIndex() {
  const tr = useTr()
  const { entries } = useLibrary()
  return (
    <div className="w-full">
      <h1 className="text-3xl font-bold tracking-tight text-stone-900 sm:text-4xl">{tr("Vedic Astrology Library")}</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-7 text-stone-600">
        {tr("{count} entries on grahas, signs, houses, nakshatras, yogas, dashas, vargas, Panchang and more, each with its sources.", { count: entries.length })}
      </p>
      <ul className="mt-6 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 xl:grid-cols-3">
        {entries.map((e) => (
          <li key={e.slug}>
            <Link prefetch={false} href={entryHref(e.slug)} className="text-stone-700 hover:underline">{e.term}</Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
