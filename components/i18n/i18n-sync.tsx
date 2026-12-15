"use client"

import { useEffect } from "react"
import { useAuth } from "@/components/auth/auth-provider"
import { updateAccountAction } from "@/lib/account/actions"
import type { AccountUpdate } from "@/lib/account/preferences"
import { defaultChartStyle, useLocale, usePickedChartStyle } from "@/lib/i18n"
import type { ChartStyle, Locale } from "@/lib/i18n/config"
import { rememberedLocale, setChartStyle, setLocale, startI18n } from "@/lib/i18n/store"

/** Saved in the background; the choice already works on this device if this fails. */
const keep = (update: AccountUpdate) => void updateAccountAction(update).catch(() => undefined)

/**
 * Starts the interface in the language used last on this device, and keeps it with the account:
 * a language saved in the account applies at sign-in; without one, the device's choice is saved to it.
 */
export function I18nSync() {
  const { user } = useAuth()
  const language = user?.preferences.language ?? null
  const chartStyle = user?.preferences.chartStyle ?? "auto"

  useEffect(startI18n, [])
  useEffect(() => {
    if (!user?.id) return
    if (language) void setLocale(language).catch(() => undefined)
    else {
      const mine = rememberedLocale()
      if (mine) keep({ language: mine })
    }
  }, [user?.id, language])
  useEffect(() => {
    if (chartStyle !== "auto") setChartStyle(chartStyle)
  }, [chartStyle])
  return null
}

/** Current language, and a setter that also saves it to the account when signed in. */
export function useLanguage(): [Locale, (next: Locale) => Promise<void>] {
  const { user } = useAuth()
  return [
    useLocale(),
    async (next) => {
      await setLocale(next)
      if (user) keep({ language: next })
    },
  ]
}

/** North or South Indian layout: the reader's own pick, otherwise the custom of the language in use. */
export function useChartStyle(): [ChartStyle, (next: ChartStyle) => void] {
  const { user } = useAuth()
  const picked = usePickedChartStyle()
  const fallback = defaultChartStyle(useLocale())
  return [
    picked ?? fallback,
    (next) => {
      setChartStyle(next)
      if (user) keep({ chartStyle: next })
    },
  ]
}
