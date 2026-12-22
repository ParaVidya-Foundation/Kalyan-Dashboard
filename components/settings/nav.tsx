"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Bell, CircleHelp, Database, Eye, Link2, ShieldCheck, SlidersHorizontal, UserRound } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const PAGES = [
  ["/settings", "Account", UserRound], ["/settings/security", "Security", ShieldCheck], ["/settings/privacy", "Privacy", Eye], ["/settings/notifications", "Notifications", Bell],
  ["/settings/preferences", "Preferences", SlidersHorizontal], ["/settings/data", "Your data", Database], ["/settings/connections", "Connected accounts", Link2], ["/settings/help", "Help and legal", CircleHelp],
] as const

/** A list beside the page; on phones and tablets a row that scrolls sideways to the open one. */
export function SettingsNav() {
  const tr = useTr()
  const path = usePathname()
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    const box = row.current
    const open = box?.querySelector<HTMLElement>("[aria-current]")
    if (box && open) box.scrollLeft = open.offsetLeft - (box.clientWidth - open.offsetWidth) / 2
  }, [path])
  return (
    <nav ref={row} aria-label={tr("Settings")} className="relative -mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 xl:sticky xl:top-24 xl:mx-0 xl:flex-col xl:overflow-visible xl:px-0">
      {PAGES.map(([href, label, Icon]) => {
        const open = path === href
        return (
          <Link key={href} href={href} aria-current={open ? "page" : undefined}
            className={cn("flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600", open ? "bg-stone-900 text-white" : "text-stone-700 hover:bg-stone-100")}>
            <Icon className="size-[1.125rem] shrink-0" aria-hidden />
            <span className="max-xl:whitespace-nowrap">{tr(label)}</span>
          </Link>
        )
      })}
    </nav>
  )
}
