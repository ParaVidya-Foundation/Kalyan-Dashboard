"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import type { BirthChart } from "@/lib/astro/types"
import { YOGA_LIBRARY, isDifficult, leadingYogas } from "@/lib/astro/yoga-library"
import { yogasOf } from "@/lib/astro/yogas-raman"
import { useTr } from "@/lib/i18n"
import { PlanetName } from "./kit"

const SHOWN = 6

/** The leading yogas of a chart on the dashboard; each name opens its library entry. */
export function YogaGlance({ chart }: { chart: BirthChart }) {
  const tr = useTr()
  const all = leadingYogas(yogasOf(chart))
  const yogas = all.filter((y) => !isDifficult(y))
  return (
    <div className="@container space-y-4">
      {yogas.length ? (
        <ul className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
          {yogas.slice(0, SHOWN).map((y) => {
            const slug = YOGA_LIBRARY[y.id ?? ""]
            const name = tr(y.name)
            return (
              <li key={y.name} className="flex flex-col rounded-2xl border border-amber-100 bg-amber-50/40 p-4">
                <p className="font-semibold text-gray-900">
                  {slug ? (
                    <Link href={`/education/library/${slug}`} className="rounded underline decoration-amber-300 underline-offset-4 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </p>
                <p className="mt-1.5 text-sm text-gray-700">{tr(y.description)}</p>
                {y.planets.length > 0 && (
                  <p className="mt-auto flex flex-wrap gap-x-3 gap-y-1.5 pt-3 text-sm text-gray-800">
                    {y.planets.map((p) => (
                      <PlanetName key={p} id={p} size={20} />
                    ))}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="text-sm text-gray-600">{tr("None of the combinations checked are present in this chart.")}</p>
      )}
      <Link href="/charts/yogas" className="group inline-flex min-h-9 items-center gap-1 rounded-lg text-sm font-medium text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500">
        {all.length > SHOWN ? tr("See all {count} yogas", { count: all.length }) : tr("See the rules")}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </div>
  )
}
