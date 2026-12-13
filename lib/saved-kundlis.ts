import type { AccountChart } from "./account/details"
import { resolveChartOptions } from "./astro/options"
import type { BirthInput, ChartOptions } from "./astro/types"
import type { BirthFormValue } from "./birth-form"
import { formatBirthDate } from "./format-birth"
import { birthKey, type SavedChart } from "./store"

/** What a saved chart already knows, shown without recalculating. */
export type KundliFacts = { lagna: string; moonSign: string; nakshatra: string; pada: number }
/** One saved kundli, from this browser or the signed-in user's account. */
export type SavedKundli = { key: string; input: BirthInput; options?: ChartOptions; facts: KundliFacts | null; isSelf: boolean; accountId: string | null }

/** Browser charts and account charts as one list: no duplicates, the user's own chart first. */
export function mergeKundlis(saved: readonly SavedChart[], account: readonly AccountChart[], userId: string | null): SavedKundli[] {
  const out = new Map<string, SavedKundli>()
  for (const { chart, accountId } of saved) {
    const { ayanamsa, nodeType, sunrise, dashaYear } = chart.meta
    const moon = chart.planets.find((p) => p.id === "Moon")
    const key = birthKey(chart.input, chart.meta)
    out.set(key, {
      key,
      input: chart.input,
      options: { ayanamsa, nodeType, sunrise, dashaYear },
      facts: moon ? { lagna: chart.ascendant.signName, moonSign: moon.signName, nakshatra: moon.nakshatra, pada: moon.pada } : null,
      isSelf: false,
      accountId: accountId ?? null,
    })
  }
  for (const c of account) {
    const key = birthKey(c.input, c.options)
    const here = out.get(key)
    out.set(key, {
      key,
      input: c.input,
      options: c.options,
      facts: here?.facts ?? (c.summary && { lagna: c.summary.lagna, moonSign: c.summary.moonSign, nakshatra: c.summary.nakshatra, pada: c.summary.pada }),
      isSelf: c.isSelf,
      // Only in the account: a report made from it must not outlive the session.
      accountId: here && !here.accountId ? null : userId,
    })
  }
  return [...out.values()].sort((a, b) => Number(b.isSelf) - Number(a.isSelf))
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

/** Every word typed must appear in the name, birth place, date (either way round) or Moon sign. */
export function searchKundlis(items: readonly SavedKundli[], query: string): SavedKundli[] {
  const words = plain(query).split(/\s+/).filter(Boolean)
  if (!words.length) return [...items]
  return items.filter((k) => {
    const text = plain([k.input.name, k.input.place.name, k.input.date, formatBirthDate(k.input.date), k.facts?.moonSign ?? ""].join(" "))
    return words.every((w) => text.includes(w))
  })
}

/** The form's answers from a saved kundli. Matching needs male or female, so "other" keeps the card's choice. */
export function importedValue({ input }: SavedKundli, current: BirthFormValue["gender"]): BirthFormValue {
  return { name: input.name, date: input.date, time: input.time, place: input.place, gender: input.gender === "other" ? current : input.gender }
}

/** True while the birth moment and place are still those of the saved kundli, so its chart still applies. */
export function isUnedited(value: BirthFormValue, { input }: SavedKundli): boolean {
  const p = value.place
  return value.date === input.date && value.time === input.time && p?.latitude === input.place.latitude && p.longitude === input.place.longitude && p.timezone === input.place.timezone
}

/**
 * Both charts must be calculated the same way. Two kundlis saved with the same settings keep
 * them; anything else uses the defaults (Lahiri, mean node).
 */
export function sharedOptions(a: SavedKundli | null, b: SavedKundli | null): ChartOptions | undefined {
  if (!a || !b) return undefined
  const [x, y] = [resolveChartOptions(a.options), resolveChartOptions(b.options)]
  return x.ayanamsa === y.ayanamsa && x.nodeType === y.nodeType ? { ayanamsa: x.ayanamsa, nodeType: x.nodeType } : undefined
}
