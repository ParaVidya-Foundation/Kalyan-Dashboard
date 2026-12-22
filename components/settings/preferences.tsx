"use client"

import { useState, useSyncExternalStore } from "react"
import { useAuth } from "@/components/auth/auth-provider"
import { updateAccountAction } from "@/lib/account/actions"
import { applyLook } from "@/lib/account/appearance"
import { AYANAMSA_OPTIONS, CHART_LANGUAGES, CHART_STYLES, MOTION, NODE_OPTIONS, TEXT_SIZES, type AccountUpdate, type Preferences } from "@/lib/account/preferences"
import { DASHA_YEARS, type DashaYearId } from "@/lib/astro/dasha"
import { useLocale } from "@/lib/i18n"
import { LOCALE_NAMES, LOCALES, type Locale } from "@/lib/i18n/config"
import { setChartStyle, setLocale } from "@/lib/i18n/store"
import { entries, Group, PageTitle, SelectRow, useAutosave } from "./kit"

const YEARS = (Object.keys(DASHA_YEARS) as DashaYearId[]).map((id): [DashaYearId, string] => [id, DASHA_YEARS[id].label])

/** Time zones this browser knows (Chrome still lists Kolkata by its old name); only the saved one while the server's HTML is being hydrated. */
let zoneCache: string[] | null = null
const browserZones = () => (zoneCache ??= typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone").map((z) => (z === "Asia/Calcutta" ? "Asia/Kolkata" : z)) : [])
const noZones: string[] = []
const neverChanges = () => () => {}

export function PreferenceSettings({ prefs }: { prefs: Preferences }) {
  const { refresh } = useAuth()
  const locale = useLocale()
  const general = useAutosave()
  const look = useAutosave()
  const charts = useAutosave()
  const [p, setP] = useState(prefs)
  const zones = useSyncExternalStore(neverChanges, browserZones, () => noZones)
  const options = [...new Set([...zones, p.timezone])].sort().map((z): [string, string] => [z, z.replaceAll("_", " ")])

  /** `show` puts a choice to work on this page at once; it runs again with the old one if saving fails. */
  const pick = <K extends keyof AccountUpdate & keyof Preferences>(group: typeof general, key: K, show?: (v: Preferences[K]) => void) => (value: Preferences[K]) => {
    const old = p[key]
    const put = (v: Preferences[K]) => (setP((now) => ({ ...now, [key]: v })), show?.(v))
    put(value)
    void group.save(() => updateAccountAction({ [key]: value } as AccountUpdate), () => put(old)).then((ok) => (ok ? refresh() : undefined))
  }
  const language = (next: Locale) =>
    general.save(async () => {
      try {
        await setLocale(next)
      } catch {
        return { ok: false, message: "The language couldn't be loaded. Check your connection and try again." }
      }
      return updateAccountAction({ language: next })
    }, () => void setLocale(locale).catch(() => undefined)).then((ok) => (ok ? refresh() : undefined))

  return (
    <>
      <PageTitle title="Preferences">Language, reading comfort and how charts are drawn. Changes are saved as you make them.</PageTitle>
      <Group title="Language and region" state={general.state}>
        <SelectRow label="Language" value={locale} options={LOCALES.map((l): [Locale, string] => [l, LOCALE_NAMES[l]])} translated={false} onChange={(l) => void language(l)} />
        <SelectRow label="Time zone" desc="For dates about your account. Charts always use the birth place's time zone." value={p.timezone} options={options} translated={false} onChange={pick(general, "timezone")} />
      </Group>
      <Group title="Appearance" state={look.state}>
        <SelectRow label="Text size" desc="For every page of Kalyan." value={p.textSize} options={entries(TEXT_SIZES)} onChange={pick(look, "textSize", (textSize) => applyLook({ textSize, motion: p.motion }))} />
        <SelectRow label="Motion" desc="Reduced motion stops animations and transitions." value={p.motion} options={entries(MOTION)} onChange={pick(look, "motion", (motion) => applyLook({ textSize: p.textSize, motion }))} />
      </Group>
      <Group title="Charts" desc="Style and planet names apply to every chart. Ayanamsa, Rahu/Ketu and dasha year apply to new kundlis; saved ones keep the settings they were made with." state={charts.state}>
        <SelectRow label="Chart style" value={p.chartStyle} options={entries(CHART_STYLES)} onChange={pick(charts, "chartStyle", (v) => setChartStyle(v === "auto" ? null : v))} />
        {locale === "en" && <SelectRow label="Planet names in charts" value={p.locale} options={entries(CHART_LANGUAGES)} translated={false} onChange={pick(charts, "locale")} />}
        <SelectRow label="Ayanamsa" value={p.ayanamsa} options={entries(AYANAMSA_OPTIONS)} onChange={pick(charts, "ayanamsa")} />
        <SelectRow label="Rahu/Ketu" value={p.nodeType} options={entries(NODE_OPTIONS)} onChange={pick(charts, "nodeType")} />
        <SelectRow label="Dasha year" value={p.dashaYear} options={YEARS} onChange={pick(charts, "dashaYear")} />
      </Group>
    </>
  )
}
