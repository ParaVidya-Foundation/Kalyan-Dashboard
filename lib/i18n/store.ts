/** The language and chart style in use on this device. Browser-side; the server always renders English. */
import { CHART_STYLE_KEY, DEFAULT_LOCALE, LOCALE_KEY, matchLocale, type ChartStyle, type Locale, type TranslatedLocale } from "./config"
import { addDictionary, hasDictionary, type Dictionary } from "./translate"

const LOADERS: Record<TranslatedLocale, () => Promise<{ default: Dictionary }>> = {
  "hi-IN": () => import("@/locales/hi-IN.json"),
  "bn-IN": () => import("@/locales/bn-IN.json"),
  "mr-IN": () => import("@/locales/mr-IN.json"),
  "te-IN": () => import("@/locales/te-IN.json"),
  "ta-IN": () => import("@/locales/ta-IN.json"),
}

let current: Locale = DEFAULT_LOCALE
let style: ChartStyle | null = null
let request = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const getLocale = () => current
export const getChartStyle = () => style

const read = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
}

export async function loadLocale(locale: Locale) {
  if (locale !== "en" && !hasDictionary(locale)) addDictionary(locale, (await LOADERS[locale]()).default)
}

/** Switches the interface in place. If the language can't be loaded, the current one stays and this rejects. */
export async function setLocale(locale: Locale, { remember = true } = {}) {
  const mine = ++request
  try {
    await loadLocale(locale)
  } finally {
    if (mine === request) delete document.documentElement.dataset.i18n
  }
  if (mine !== request) return
  if (remember) write(LOCALE_KEY, locale)
  document.documentElement.lang = locale
  if (current === locale) return
  current = locale
  emit()
}

/** null goes back to the layout of the language. */
export function setChartStyle(next: ChartStyle | null, { remember = true } = {}) {
  if (remember) write(CHART_STYLE_KEY, next ?? "")
  if (style === next) return
  style = next
  emit()
}

/** The language chosen on this device before, or null for someone who never chose. */
export const rememberedLocale = () => matchLocale(read(LOCALE_KEY))

/** Applies what this device remembers, and follows choices made in other tabs. */
export function startI18n() {
  const apply = () => {
    const saved = read(CHART_STYLE_KEY)
    setChartStyle(saved === "north" || saved === "south" ? saved : null, { remember: false })
    void setLocale(rememberedLocale() ?? DEFAULT_LOCALE, { remember: false }).catch(() => undefined)
  }
  apply()
  const onStorage = (e: StorageEvent) => (e.key === LOCALE_KEY || e.key === CHART_STYLE_KEY) && apply()
  window.addEventListener("storage", onStorage)
  return () => window.removeEventListener("storage", onStorage)
}
