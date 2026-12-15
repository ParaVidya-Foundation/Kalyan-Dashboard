"use client"

import { Fragment, useSyncExternalStore, type ReactNode } from "react"
import { DEFAULT_LOCALE, LOCALE_CHART_STYLE, type ChartStyle, type Locale } from "./config"
import { getChartStyle, getLocale, subscribe } from "./store"
import { intlTag, translate, type Params } from "./translate"

export interface Translate {
  (text: string, params?: Params): string
  <N extends ReactNode>(node: N): N
}

const bind = (locale: () => Locale): Translate =>
  ((node: unknown, params?: Params) => (typeof node === "string" ? translate(locale(), node, params) : node)) as Translate

const bound = new Map<Locale, Translate>()
const boundTo = (locale: Locale) => {
  let t = bound.get(locale)
  if (!t) bound.set(locale, (t = bind(() => locale)))
  return t
}

/** For helpers called while a component renders or handles an event; the component itself must call `useTr()`. */
export const tr = bind(getLocale)

export const useLocale = (): Locale => useSyncExternalStore(subscribe, getLocale, () => DEFAULT_LOCALE)

/** The translate function of the current language. The component re-renders when the language changes. */
export const useTr = (): Translate => boundTo(useLocale())

/** Translated text inside server components: `<T>Career and profession</T>`. */
export function T({ children, v }: { children: string; v?: Params }) {
  return <>{useTr()(children, v)}</>
}

/** The layout picked on this device, if any. */
export const usePickedChartStyle = () => useSyncExternalStore(subscribe, getChartStyle, () => null)

export const defaultChartStyle = (locale: Locale): ChartStyle => LOCALE_CHART_STYLE[locale]

/** `Intl.DateTimeFormat` in the current language; `english` is the tag used for English. */
export const dateTime = (english: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(intlTag(getLocale(), english), options)

/**
 * A translated sentence with elements inside it: `<Tx k="Rising sign: {sign}" v={{ sign: <b>…</b> }} />`.
 * Each language puts the elements where its own word order needs them.
 */
export function Tx({ k, v }: { k: string; v: Record<string, ReactNode> }) {
  const t = useTr()
  return (
    <>
      {t(k, Object.fromEntries(Object.keys(v).map((name) => [name, `\u0001${name}\u0001`])))
        .split("\u0001")
        .map((part, i) => (i % 2 ? <Fragment key={i}>{t(v[part])}</Fragment> : part))}
    </>
  )
}
