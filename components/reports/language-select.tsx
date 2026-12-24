"use client"

import { ChevronDown, Languages } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config"
import { cn } from "@/lib/utils"

/** The language of the report, which need not be the site's. A plain select, so that it also opens inside the preview's dialog. */
export function LanguageSelect({ value, onChange, disabled, dark, className }: { value: Locale; onChange: (next: Locale) => void; disabled?: boolean; dark?: boolean; className?: string }) {
  const tr = useTr()
  return (
    <span className={cn("relative block min-w-0", dark ? "text-white" : "text-stone-800", disabled && "opacity-60", className)}>
      <Languages aria-hidden className={cn("pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2", dark ? "text-amber-300" : "text-[#8C1D2C]")} />
      <select
        aria-label={tr("Report language")} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as Locale)}
        className={cn("min-h-11 w-full cursor-pointer appearance-none truncate rounded-xl border bg-none py-0 pl-9 pr-9 text-sm font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 disabled:cursor-default", dark ? "border-white/20 bg-stone-800 hover:border-white/40 focus-visible:ring-amber-400" : "border-stone-300 bg-white hover:border-amber-400 hover:bg-amber-50 focus-visible:ring-amber-500")}
      >
        {LOCALES.map((l) => <option key={l} value={l} lang={l}>{l === "en" ? tr("{name} (original)", { name: LOCALE_NAMES[l] }) : LOCALE_NAMES[l]}</option>)}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 opacity-70" />
    </span>
  )
}
