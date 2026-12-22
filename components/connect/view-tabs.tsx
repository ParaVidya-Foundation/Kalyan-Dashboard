"use client"

import { useId, type ReactNode } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export type ViewTab = { id: string; label: string; icon: ReactNode; panel: ReactNode }

/**
 * The row of sections under a profile, as on Instagram: one is open, the rest are a tap away. The open
 * one is in the address (?tab=), so a reload, a shared link and the back button come back to it.
 */
export function ViewTabs({ tabs, label }: { tabs: ViewTab[]; label: string }) {
  const tr = useTr()
  const base = useId()
  const path = usePathname()
  const query = useSearchParams()
  const asked = query.get("tab")
  const open = tabs.some((t) => t.id === asked) ? asked : tabs[0]?.id
  // Only the address changes: nothing is asked from the server.
  const setOpen = (id: string) => {
    document.getElementById(`${base}${id}`)?.scrollIntoView({ block: "nearest", inline: "nearest" })
    const next = new URLSearchParams(query)
    if (id === tabs[0]?.id) next.delete("tab")
    else next.set("tab", id)
    window.history.replaceState(null, "", next.size ? `${path}?${next}` : path)
  }
  const move = (e: React.KeyboardEvent, i: number) => {
    const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null
    if (to === null) return
    const next = tabs[(to + tabs.length) % tabs.length]
    setOpen(next.id)
    document.getElementById(`${base}${next.id}`)?.focus()
  }
  return (
    <div>
      <div role="tablist" aria-label={tr(label)} className="flex justify-between gap-1 overflow-x-auto border-t border-stone-200 [scrollbar-width:none] sm:[justify-content:safe_center] sm:gap-6 lg:gap-8">
        {tabs.map((t, i) => {
          const on = t.id === open
          return (
            <button
              key={t.id}
              id={`${base}${t.id}`}
              type="button"
              role="tab"
              aria-selected={on}
              aria-controls={`${base}${t.id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setOpen(t.id)}
              onKeyDown={(e) => move(e, i)}
              className={cn("-mt-px inline-flex min-h-12 shrink-0 items-center gap-2 border-t px-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-amber-600 [&_svg]:size-4", on ? "border-stone-900 text-stone-900" : "border-transparent text-stone-500 hover:text-stone-900")}
            >
              {t.icon}
              <span className="max-sm:text-xs">{tr(t.label)}</span>
            </button>
          )
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} id={`${base}${t.id}-panel`} role="tabpanel" aria-labelledby={`${base}${t.id}`} hidden={t.id !== open} className="pt-8">{t.panel}</div>
      ))}
    </div>
  )
}
