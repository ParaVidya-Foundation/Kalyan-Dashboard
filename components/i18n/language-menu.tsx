"use client"

import { useState } from "react"
import { Check, Languages, Loader2 } from "lucide-react"
import { useLanguage } from "./i18n-sync"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import * as Menu from "@radix-ui/react-dropdown-menu"
import { toast } from "@/hooks/use-toast"
import { useTr } from "@/lib/i18n"
import { LOCALES, LOCALE_NAMES, type Locale } from "@/lib/i18n/config"

/** Language selector of the header. Names stay in their own script, so anyone can find theirs. */
export function LanguageMenu() {
  const tr = useTr()
  const [locale, choose] = useLanguage()
  const [loading, setLoading] = useState(false)

  const pick = async (next: string) => {
    if (next === locale) return
    setLoading(true)
    try {
      await choose(next as Locale)
    } catch {
      toast({ title: tr("The language couldn't be loaded. Check your connection and try again."), variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={tr("Language: {name}", { name: LOCALE_NAMES[locale] })}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-gray-200/80 bg-white/70 px-2.5 text-xs font-medium text-gray-800 outline-none transition hover:bg-white focus-visible:ring-2 focus-visible:ring-amber-500 data-[state=open]:bg-white dark:border-white/10 dark:bg-neutral-800 dark:text-gray-100 sm:px-3"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin opacity-70" aria-hidden /> : <Languages className="h-4 w-4 opacity-70" aria-hidden />}
        <span lang={locale}>{LOCALE_NAMES[locale]}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44 rounded-2xl border border-amber-100 bg-white p-1.5 shadow-xl">
        <DropdownMenuRadioGroup value={locale} onValueChange={(v) => void pick(v)}>
          {LOCALES.map((l) => (
            <Menu.RadioItem
              key={l}
              value={l}
              lang={l}
              className="flex min-h-10 cursor-pointer select-none items-center justify-between gap-3 rounded-xl px-3 text-sm text-gray-800 outline-none data-[highlighted]:bg-amber-50 data-[state=checked]:font-semibold data-[state=checked]:text-gray-950"
            >
              {LOCALE_NAMES[l]}
              <Menu.ItemIndicator>
                <Check className="h-4 w-4 text-amber-600" aria-hidden />
              </Menu.ItemIndicator>
            </Menu.RadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
