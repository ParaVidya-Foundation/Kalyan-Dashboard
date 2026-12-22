"use client"

import Link from "next/link"
import { SlidersHorizontal } from "lucide-react"
import { Btn, SelectField, TextField } from "@/components/research/library/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { KINDS, LANGUAGES, SYSTEMS, type PeopleFilters } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { useLiveSearch } from "./use-live-search"

/** Every search has an address. */
export function PeopleSearch({ filters: f }: { filters: PeopleFilters }) {
  const tr = useTr()
  const options = (all: Record<string, string>): [string, string][] => [["", tr("All")], ...Object.entries(all).map(([k, v]): [string, string] => [k, tr(v)])]
  const { q: _q, ...narrow } = f
  const { form, pending } = useLiveSearch("/people", f)
  return (
    <form {...form} className={`${CARD} space-y-4 p-4 sm:p-5`}>
      <div className="flex items-end gap-2">
        <TextField name="q" type="search" label="Name, username, field or institution" defaultValue={f.q} maxLength={100} className="min-w-0 flex-1" />
        <Btn type="submit" busy={pending}>{tr("Search")}</Btn>
      </div>
      <details open={Object.keys(narrow).length > 0}>
        <summary className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-stone-800"><SlidersHorizontal className="size-4" aria-hidden />{tr("Filters")}</summary>
        <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          <SelectField name="kind" label="Profile type" defaultValue={f.kind ?? ""} options={options(KINDS)} />
          <SelectField name="system" label="Tradition" defaultValue={f.system ?? ""} options={options(SYSTEMS)} />
          <SelectField name="language" label="Language" defaultValue={f.language ?? ""} options={options(LANGUAGES)} />
          <TextField name="field" label="Expertise or skill" defaultValue={f.field} maxLength={60} />
          <TextField name="interest" label="Research interest" defaultValue={f.interest} maxLength={60} />
          <TextField name="place" label="City, state or country" defaultValue={f.place} maxLength={80} />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-stone-800"><input type="checkbox" name="verified" value="1" defaultChecked={!!f.verified} className="size-5 accent-amber-700" />{tr("Only people our team has checked")}</label>
          {Object.keys(f).length > 0 && <Link href="/people" className={`${LINK} text-sm`}>{tr("Clear filters")}</Link>}
        </div>
      </details>
    </form>
  )
}
