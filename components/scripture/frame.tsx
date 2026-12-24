"use client"

import { useSyncExternalStore, type ReactNode } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Moon, Sun } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Colours of the scripture pages, for reading by day and by night. Text on every surface has a contrast of at least 4.5. */
const DAY = cn("[--s-bg:#faf7f0] [--s-card:#ffffff] [--s-soft:#f4eee1] [--s-ink:#292017] [--s-muted:#6b5d4d] [--s-line:#e5dac6] [--s-accent:#8a3b12] [--s-on:#ffffff] [color-scheme:light]")
const NIGHT = cn("[--s-bg:#171310] [--s-card:#211b16] [--s-soft:#2c241d] [--s-ink:#f3eadc] [--s-muted:#bfae98] [--s-line:#43372b] [--s-accent:#f0a868] [--s-on:#1c140c] [color-scheme:dark]")

const KEY = "kalyan:scripture-night"
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
const stored = () => {
  try {
    return localStorage.getItem(KEY) === "1"
  } catch {
    return false
  }
}

export const FOCUS = cn("focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--s-bg)]")
export const PANEL = "rounded-2xl border border-[var(--s-line)] bg-[var(--s-card)]"
export const LINK = `rounded text-[var(--s-accent)] underline-offset-4 hover:underline ${FOCUS}`
export const BUTTON = `inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--s-line)] bg-[var(--s-card)] px-4 text-sm font-medium text-[var(--s-ink)] transition-colors hover:bg-[var(--s-soft)] disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 ${FOCUS}`
/** Sanskrit needs its own letters and more room than Latin text, in every interface language. */
export const SANSKRIT = cn("whitespace-pre-line [font-family:var(--font-indic),serif] leading-[1.9]")

const TABS = [
  { href: "/scripture", label: "Ask" },
  { href: "/scripture/library", label: "Library" },
]

export function ScriptureFrame({ children }: { children: ReactNode }) {
  const tr = useTr()
  const path = usePathname()
  const night = useSyncExternalStore(subscribe, stored, () => false)
  const toggle = () => {
    try {
      localStorage.setItem(KEY, night ? "0" : "1")
    } catch {}
    for (const l of listeners) l()
  }
  return (
    <div className={cn("min-h-[calc(100dvh-4rem)] bg-[var(--s-bg)] font-inter text-[var(--s-ink)] transition-colors motion-reduce:transition-none", night ? NIGHT : DAY)}>
      <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
        <nav aria-label={tr("Scripture AI")} className="mb-8 flex items-center gap-1 border-b border-[var(--s-line)]">
          {TABS.map(({ href, label }) => {
            const here = href === "/scripture" ? path === href : path !== "/scripture"
            return (
              <Link key={href} href={href} aria-current={here ? "page" : undefined} className={cn("-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-medium", FOCUS, here ? "border-[var(--s-accent)] text-[var(--s-ink)]" : "border-transparent text-[var(--s-muted)] hover:text-[var(--s-ink)]")}>
                {tr(label)}
              </Link>
            )
          })}
          <button type="button" onClick={toggle} aria-pressed={night} className={cn("ml-auto grid size-11 place-items-center rounded-full text-[var(--s-muted)] hover:text-[var(--s-ink)]", FOCUS)}>
            {night ? <Sun aria-hidden className="size-5" /> : <Moon aria-hidden className="size-5" />}
            <span className="sr-only">{tr("Dark background")}</span>
          </button>
        </nav>
        {children}
      </div>
    </div>
  )
}
