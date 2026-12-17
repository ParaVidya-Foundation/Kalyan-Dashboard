/**
 * Translations of library entries, kept apart from the interface catalogue (`locales/*.json`) and
 * loaded only when a reader picks that language. Each file maps a slug to the fields translated so
 * far; anything missing falls back to English.
 */
import type { TranslatedLocale } from "@/lib/i18n/config"

export type EntryText = { term?: string; english?: string; short?: string }
export type EntryTexts = Record<string, EntryText>

const LOADERS: Record<TranslatedLocale, () => Promise<{ default: EntryTexts }>> = {
  "hi-IN": () => import("./hi-IN.json"),
  "bn-IN": () => import("./bn-IN.json"),
  "mr-IN": () => import("./mr-IN.json"),
  "te-IN": () => import("./te-IN.json"),
  "ta-IN": () => import("./ta-IN.json"),
}

const cache = new Map<string, Promise<EntryTexts>>()

export function loadEntryTexts(locale: string): Promise<EntryTexts> | null {
  const load = LOADERS[locale as TranslatedLocale]
  if (!load) return null
  if (!cache.has(locale)) cache.set(locale, load().then((m) => m.default).catch(() => ({})))
  return cache.get(locale)!
}

export const TRANSLATED_ENTRY_LOCALES = Object.keys(LOADERS) as TranslatedLocale[]
