"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useSelectedLayoutSegment } from "next/navigation"
import { BookMarked, Layers, Menu, ScrollText, Settings, ShoppingBag, User } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { dashboardNavLinks } from "@/lib/dashboard-data"
import { useTr } from "@/lib/i18n"
import { NO_PAGE } from "@/lib/tool-sections"
import { isProfilePath } from "@/lib/usernames"
import { cn } from "@/lib/utils"

const ITEM = "flex min-h-12 items-center gap-4 rounded-lg px-3 text-base max-lg:min-w-0 max-lg:flex-1 max-lg:justify-center max-lg:px-0 outline-none transition-colors hover:bg-stone-100 focus-visible:ring-2 focus-visible:ring-amber-600"
const ICONS = { User, ShoppingBag, Settings, ScrollText, BookMarked, Layers } as const

/** Pages with the account menu beside them. */
const SECTIONS = ["/profile", "/Cart", "/settings", "/KundliCloud", "/research/my", "/account/professional"]
/** The learning path: with the menu for signed-in people only, because guests can open its stages too. */
const LEARNING = "/your-test"
const under = (path: string, sections: string[]) => sections.some((s) => path === s || path.startsWith(`${s}/`))

/**
 * Mounted once in the root layout, like ToolShellGate, so the account menu stays in place while the page
 * beside it changes. A profile (/username) has the menu only for its owner: the server marks that page
 * with `data-own-profile` and globals.css shows the menu, so it is there from the first paint.
 */
export function AccountShellGate({ children }: { children: ReactNode }) {
  const path = usePathname() || ""
  const missing = useSelectedLayoutSegment() === NO_PAGE
  const profile = isProfilePath(path)
  const learning = under(path, [LEARNING])
  if (missing || (!profile && !learning && !under(path, SECTIONS))) return <>{children}</>
  return <AccountShell path={path} profile={profile} learning={learning}>{children}</AccountShell>
}

function AccountShell({ path, profile, learning, children }: { path: string; profile: boolean; learning: boolean; children: ReactNode }) {
  const tr = useTr()
  const { user, status } = useAuth()
  /** null until somebody chooses: icons only on small laptops, the full menu from 1280px (globals.css). */
  const [collapsed, setCollapsed] = useState<boolean | null>(null)
  const mine = user?.username ? `/${user.username}` : "/profile"
  // The server marks the first paint; once the account is known, a profile that is still loading keeps the menu too.
  const always = learning ? status === "signed-in" : !profile || path === mine
  return (
    <div data-account-shell={always ? "always" : "own"} className="relative isolate z-[1] min-h-[100vh] bg-white font-inter lg:flex">
      {/* Fixed to the window's edge; globals.css moves the site footer clear of it. On phones it is a row of icons under the header. */}
      <nav
        data-dock={collapsed === null ? "auto" : collapsed ? "narrow" : "wide"}
        aria-label={tr("Menu")}
        className={cn(
          "sticky top-14 z-20 flex shrink-0 justify-around border-b border-stone-200 bg-white px-2 py-1 md:top-16 lg:fixed lg:bottom-0 lg:left-0 lg:flex-col lg:justify-start lg:gap-1 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:px-3 lg:py-6",
          "lg:[@media(max-height:640px)]:gap-0 lg:[@media(max-height:640px)]:py-2",
          collapsed === null ? "lg:w-[4.75rem] xl:w-54" : collapsed ? "lg:w-[4.75rem]" : "lg:w-54",
        )}
      >
        {dashboardNavLinks.map((link) => {
          const Icon = ICONS[link.icon] ?? Menu
          const href = link.href === "/profile" ? mine : link.href
          const active = path === href || (link.href === "/profile" ? profile || under(path, ["/account/professional"]) : under(path, [link.href === "/research/my/library" ? "/research/my" : href]))
          return (
            <Link key={link.href} href={href} aria-current={active ? "page" : undefined} title={tr(link.label)} className={cn(ITEM, active ? "font-semibold text-stone-950" : "text-stone-700")}>
              <Icon className="size-6 shrink-0" strokeWidth={active ? 2.4 : 1.7} aria-hidden />
              <span className={cn("max-lg:sr-only", collapsed ? "lg:sr-only" : collapsed === null && "max-xl:sr-only")}>{tr(link.label)}</span>
            </Link>
          )
        })}
        <button type="button" onClick={() => setCollapsed((v) => !(v ?? window.matchMedia("(max-width: 1279px)").matches))} aria-label={tr("Menu")} aria-expanded={collapsed === null ? undefined : !collapsed} title={tr("Menu")} className={cn(ITEM, "mt-auto text-stone-700 max-lg:hidden")}>
          <Menu className="size-6 shrink-0" strokeWidth={1.7} aria-hidden />
          <span className={cn(collapsed ? "sr-only" : collapsed === null && "max-xl:sr-only")}>{tr("Menu")}</span>
        </button>
      </nav>
      <div data-beside-dock className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
