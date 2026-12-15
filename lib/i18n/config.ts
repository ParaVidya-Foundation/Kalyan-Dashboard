/** Languages Kalyan is shown in. English is the source language and the fallback for every other one. */
export const LOCALES = ["en", "hi-IN", "bn-IN", "mr-IN", "te-IN", "ta-IN"] as const
export type Locale = (typeof LOCALES)[number]
export type TranslatedLocale = Exclude<Locale, "en">
export const DEFAULT_LOCALE: Locale = "en"

/** Each language's own name, in its own script (never translated). */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  "hi-IN": "हिन्दी",
  "bn-IN": "বাংলা",
  "mr-IN": "मराठी",
  "te-IN": "తెలుగు",
  "ta-IN": "தமிழ்",
}

export type ChartStyle = "north" | "south"
/** Chart layout each language starts with; a style the user picks always wins. */
export const LOCALE_CHART_STYLE: Record<Locale, ChartStyle> = { en: "north", "hi-IN": "north", "bn-IN": "north", "mr-IN": "north", "te-IN": "south", "ta-IN": "south" }

export const LOCALE_KEY = "kalyan-locale"
export const CHART_STYLE_KEY = "kalyan-chart-style"

/** "hi", "hi_in" or "hi-IN" → "hi-IN"; anything unsupported → null. */
export function matchLocale(value: unknown): Locale | null {
  if (typeof value !== "string" || !value) return null
  const language = value.toLowerCase().split(/[-_]/)[0]
  return LOCALES.find((l) => l.split("-")[0] === language) ?? null
}

/**
 * Runs before the first paint. Pages are static English HTML, so a reader of another language would
 * see a flash of English; this hides the body until that language is ready (3 seconds at most).
 */
export const LOCALE_BOOT_SCRIPT = `try{var l=localStorage.getItem(${JSON.stringify(LOCALE_KEY)});if(l&&l!=="en"&&${JSON.stringify(LOCALES)}.indexOf(l)>0){var d=document.documentElement;d.lang=l;d.dataset.i18n="pending";setTimeout(function(){delete d.dataset.i18n},3000)}}catch(e){}`
