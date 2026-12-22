"use client"

import { Btn, SelectField, TextField } from "@/components/research/library/kit"
import { CARD } from "@/components/research/library/styles"
import { PROJECT_STATUS, SYSTEMS } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { useLiveSearch } from "./use-live-search"

export function ProjectSearch({ filters: f }: { filters: { q?: string; status?: string; system?: string } }) {
  const tr = useTr()
  const { form, pending } = useLiveSearch("/projects", f)
  const all: [string, string] = ["", tr("All")]
  return (
    <form {...form} className={`${CARD} flex flex-wrap items-end gap-3 p-4 sm:p-5`}>
      <TextField name="q" type="search" label="Topic or expertise" defaultValue={f.q} maxLength={100} className="min-w-48 flex-1" />
      <SelectField name="system" label="Astrology system" defaultValue={f.system ?? ""} className="min-w-40" options={[all, ...Object.entries(SYSTEMS).map(([k, v]): [string, string] => [k, tr(v)])]} />
      <SelectField name="status" label="Status" defaultValue={f.status ?? ""} className="min-w-40" options={[all, ...(["open", "active", "completed"] as const).map((k): [string, string] => [k, tr(PROJECT_STATUS[k])])]} />
      <Btn type="submit" busy={pending}>{tr("Search")}</Btn>
    </form>
  )
}
