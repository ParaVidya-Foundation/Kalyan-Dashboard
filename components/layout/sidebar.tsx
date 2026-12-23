"use client"

import { type KeyboardEvent as ReactKeyboardEvent, memo, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ChevronDown, Menu, PanelLeftClose, PanelLeftOpen, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { NAV_SECTIONS, moduleForPath, sectionOf, type NavModule, type NavSection } from "@/lib/nav/modules"
import { useNavStore } from "@/lib/nav/nav-store"
import { ModuleIcon, SidebarSearch, type SidebarSearchHandle } from "@/components/layout/sidebar-search"
import { useTr } from "@/lib/i18n"

type Device = "mobile" | "tablet" | "laptop" | "desktop"

const QUERIES = ["(min-width: 768px)", "(min-width: 1024px)", "(min-width: 1536px)"]
const watchDevice = (onChange: () => void) => {
  const lists = QUERIES.map((q) => window.matchMedia(q))
  lists.forEach((l) => l.addEventListener("change", onChange))
  return () => lists.forEach((l) => l.removeEventListener("change", onChange))
}
const readDevice = (): Device => {
  const [md, lg, wide] = QUERIES.map((q) => window.matchMedia(q).matches)
  return wide ? "desktop" : lg ? "laptop" : md ? "tablet" : "mobile"
}

/** Sections open until the visitor says otherwise. The one holding the current page always opens. */
const OPEN_BY_DEFAULT = new Set(["kundli", "birth-chart", "today"])

const iconButton =
  "grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-indigo-900/65 outline-none transition duration-200 hover:bg-white hover:text-indigo-950 hover:shadow-[0_4px_14px_-6px_rgba(30,27,75,0.3)] focus-visible:ring-2 focus-visible:ring-amber-500"

const NavLink = memo(function NavLink({ item, active, onNavigate }: { item: NavModule; active: boolean; onNavigate: () => void }) {
  const tr = useTr()
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "group relative flex min-h-11 items-center gap-3 rounded-xl px-2 text-sm outline-none transition-[background-color,color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 md:min-h-10",
        active
          ? "bg-gradient-to-r from-indigo-950 to-indigo-900 font-medium text-white shadow-[0_8px_20px_-10px_rgba(30,27,75,0.75)]"
          : "text-indigo-950/80 hover:bg-white/85 hover:text-indigo-950 hover:shadow-[0_4px_14px_-8px_rgba(30,27,75,0.3)]",
      )}
    >
      <ModuleIcon item={item} active={active} />
      <span className="min-w-0 flex-1 truncate transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transform-none">{tr(item.label)}</span>
      {item.soon && (
        <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[11px]", active ? "bg-white/15 text-white" : "bg-indigo-950/[0.06] text-indigo-950/70")}>{tr("Soon")}</span>
      )}
    </Link>
  )
})

const Section = memo(function Section({
  section,
  activeHref,
  open,
  onToggle,
  onNavigate,
}: {
  section: NavSection
  /** Set only when the current page is in this section, so other sections don't re-render. */
  activeHref?: string
  open: boolean
  onToggle: (id: string, open: boolean) => void
  onNavigate: () => void
}) {
  const tr = useTr()
  const id = useId()
  const Icon = section.icon
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => onToggle(section.id, !open)}
        className="flex h-11 w-full items-center gap-3 rounded-xl px-2 text-left text-[13px] font-semibold text-indigo-950 outline-none transition-colors hover:bg-indigo-950/[0.04] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-500 md:h-10"
      >
        <span className="grid w-8 shrink-0 place-items-center">
          <Icon aria-hidden className={cn("h-4 w-4", activeHref ? "text-amber-600" : "text-indigo-900/55")} strokeWidth={1.75} />
        </span>
        <span className="flex-1 truncate">{tr(section.title)}</span>
        {!open && activeHref && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
        <ChevronDown aria-hidden className={cn("h-4 w-4 text-indigo-900/45 transition-transform duration-300 motion-reduce:transition-none", !open && "-rotate-90")} />
      </button>
      <div
        id={id}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <ul className="min-h-0 space-y-0.5 overflow-hidden">
          {section.items.map((item) => (
            <li key={item.href} className="last:pb-2">
              <NavLink item={item} active={item.href === activeHref} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
})

/** Label that appears beside a compact-mode button on hover or keyboard focus. */
function Tooltip({ children }: { children: string }) {
  const tr = useTr()
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute left-full top-1/2 z-10 ml-3 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-lg bg-indigo-950 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-150 group-hover/tip:translate-x-0 group-hover/tip:opacity-100 group-has-[:focus-visible]/tip:translate-x-0 group-has-[:focus-visible]/tip:opacity-100"
    >
      {tr(children)}
    </span>
  )
}

/**
 * Compact mode: one button per category. Hovering or tapping it opens that category's links
 * beside the rail, so every module stays one step away without a 40-icon column.
 */
function Rail({ current, onSearch, onExpand }: { current?: NavModule; onSearch: () => void; onExpand: () => void }) {
  const tr = useTr()
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [flyout, setFlyout] = useState<{ id: string; top: number } | null>(null)
  const [top, setTop] = useState(0)
  const section = NAV_SECTIONS.find((s) => s.id === flyout?.id)
  const currentSection = current && sectionOf(current.href)?.id

  const show = (id: string, button: HTMLElement) => {
    clearTimeout(timer.current)
    const offset = button.getBoundingClientRect().top - (root.current?.getBoundingClientRect().top ?? 0)
    setFlyout((f) => (f?.id === id ? f : { id, top: offset }))
  }
  const hide = useCallback(() => {
    clearTimeout(timer.current)
    setFlyout(null)
  }, [])
  const hideSoon = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setFlyout(null), 180)
  }

  useEffect(() => () => clearTimeout(timer.current), [])

  // Keep tall categories inside the rail's height.
  useLayoutEffect(() => {
    if (!flyout || !panel.current || !root.current) return
    setTop(Math.min(flyout.top, Math.max(8, root.current.clientHeight - panel.current.offsetHeight - 8)))
  }, [flyout])

  useEffect(() => {
    if (!flyout) return
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) hide()
    }
    document.addEventListener("pointerdown", outside)
    return () => document.removeEventListener("pointerdown", outside)
  }, [flyout, hide])

  return (
    <div
      ref={root}
      className="relative flex h-full flex-col"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !flyout) return
        root.current?.querySelector<HTMLElement>(`[data-section="${flyout.id}"]`)?.focus()
        hide()
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget)) hide()
      }}
    >
      <div className="flex flex-col items-center gap-1 pb-2 pt-3">
        <div className="group/tip relative">
          <button type="button" aria-label={tr("Expand sidebar")} onClick={onExpand} onMouseEnter={hide} className={iconButton}>
            <PanelLeftOpen className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <Tooltip>{tr("Expand sidebar")}</Tooltip>
        </div>
        <div className="group/tip relative">
          <button type="button" aria-label={tr("Search astrology tools")} onClick={onSearch} onMouseEnter={hide} className={iconButton}>
            <Search className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <Tooltip>{tr("Search (Ctrl K)")}</Tooltip>
        </div>
      </div>
      <nav
        aria-label={tr("Astrology tools")}
        className="flex min-h-0 flex-1 flex-col items-center gap-1 overflow-y-auto border-t border-indigo-950/[0.07] py-2 [scrollbar-width:none]"
      >
        {NAV_SECTIONS.map((s) => {
          const Icon = s.icon
          const on = s.id === currentSection
          const opened = flyout?.id === s.id
          return (
            <button
              key={s.id}
              type="button"
              data-section={s.id}
              aria-label={tr(s.title)}
              aria-expanded={opened}
              aria-controls={opened ? "nav-flyout" : undefined}
              onPointerEnter={(e) => e.pointerType === "mouse" && show(s.id, e.currentTarget)}
              onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
              onClick={(e) => {
                show(s.id, e.currentTarget)
                // Opened from the keyboard: step into the links.
                if (e.detail === 0) requestAnimationFrame(() => panel.current?.querySelector("a")?.focus())
              }}
              className={cn(
                iconButton,
                on &&
                  "bg-gradient-to-br from-indigo-950 to-indigo-900 text-amber-300 shadow-[0_8px_20px_-10px_rgba(30,27,75,0.75)] hover:text-amber-200",
                opened && !on && "bg-white text-indigo-950",
              )}
            >
              <Icon className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )
        })}
      </nav>

      {section && (
        <div
          id="nav-flyout"
          ref={panel}
          key={section.id}
          role="group"
          aria-label={tr(section.title)}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={(e) => e.pointerType === "mouse" && hideSoon()}
          style={{ top }}
          className="nav-scroll absolute left-full ml-2 max-h-[calc(100%-1rem)] w-64 nav-in overflow-y-auto overscroll-contain rounded-2xl border border-white/80 bg-white/95 p-2 shadow-[0_24px_60px_-20px_rgba(30,27,75,0.4)] ring-1 ring-indigo-950/[0.06] backdrop-blur-xl"
        >
          <p className="px-2 pb-1.5 pt-1 text-[13px] font-semibold text-indigo-950">{tr(section.title)}</p>
          <ul className="space-y-0.5">
            {section.items.map((item) => (
              <li key={item.href}>
                <NavLink item={item} active={item.href === current?.href} onNavigate={hide} />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/**
 * Navigation for the astrology tools. Wide screens: full sidebar, or a compact rail if the
 * visitor collapses it. Tablets: the rail, with the full sidebar opening over the page.
 * Phones: a drawer behind the "Tools" button.
 */
export default function Sidebar({ className }: { className?: string }) {
  const tr = useTr()
  const pathname = usePathname() || "/"
  const current = moduleForPath(pathname)
  const currentHref = current?.href
  const currentSection = currentHref ? sectionOf(currentHref)?.id : undefined

  const device = useSyncExternalStore<Device>(watchDevice, readDevice, () => "desktop")
  const [ready, setReady] = useState(false)
  /** Opened over the page: the phone drawer, or the full sidebar on top of the compact rail. */
  const [overlay, setOverlay] = useState(false)
  const collapsed = useNavStore((s) => s.collapsed)
  const setCollapsed = useNavStore((s) => s.setCollapsed)
  const openSections = useNavStore((s) => s.openSections)
  const setSection = useNavStore((s) => s.setSection)
  const addVisit = useNavStore((s) => s.addVisit)

  const aside = useRef<HTMLElement>(null)
  const search = useRef<SidebarSearchHandle>(null)
  const navBox = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const wantsSearch = useRef(false)

  const mobile = device === "mobile"
  const compact = ready && !mobile && (device === "tablet" || (collapsed ?? device === "laptop"))
  const railOnly = compact && !overlay
  const drawerOpen = mobile && overlay

  useLayoutEffect(() => {
    void useNavStore.persist.rehydrate()
    setReady(true)
  }, [])

  const closeOverlay = useCallback(() => setOverlay(false), [])

  const openSearch = useCallback(() => {
    if (search.current && (!mobile || overlay)) return search.current.focus()
    wantsSearch.current = true
    setOverlay(true)
  }, [mobile, overlay])

  // A layout change (rotation, window resize) starts from the closed state.
  useEffect(() => setOverlay(false), [device])

  // Count visits for "Frequently used".
  useEffect(() => {
    if (ready && currentHref) addVisit(currentHref)
  }, [ready, currentHref, addVisit])

  // Open the section of the page being shown.
  useEffect(() => {
    if (ready && currentSection) setSection(currentSection, true)
  }, [ready, currentSection, currentHref, setSection])

  // Bring the current page's link into view inside the list, without moving the page itself.
  useEffect(() => {
    if (railOnly || (mobile && !overlay)) return
    const t = setTimeout(() => {
      const box = navBox.current
      const link = box?.querySelector<HTMLElement>('[aria-current="page"]')
      if (!box || !link) return
      const b = box.getBoundingClientRect()
      const l = link.getBoundingClientRect()
      if (l.top < b.top || l.bottom > b.bottom) box.scrollTo({ top: box.scrollTop + l.top - b.top - b.height / 3, behavior: "smooth" })
    }, 320) // after the section has finished opening
    return () => clearTimeout(t)
  }, [currentHref, railOnly, mobile, overlay])

  // Ctrl/⌘ K anywhere, or "/" when not typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const typing = !!target?.closest?.("input, textarea, select, [contenteditable='true']")
      const combo = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k"
      const slash = e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey
      if (!combo && !slash) return
      e.preventDefault()
      openSearch()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [openSearch])

  // Move focus into whatever just opened.
  useEffect(() => {
    if (!overlay) return
    if (wantsSearch.current) {
      wantsSearch.current = false
      search.current?.focus()
    } else aside.current?.querySelector<HTMLElement>("[data-close]")?.focus({ preventScroll: true })
  }, [overlay])

  // Phone drawer: hold the page still until it closes, then give focus back.
  useEffect(() => {
    if (!drawerOpen) return
    const button = menuButton.current
    const before = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = before
      button?.focus({ preventScroll: true })
    }
  }, [drawerOpen])

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (!overlay) return
    if (e.key === "Escape") return closeOverlay()
    // Phone drawer: keep Tab inside it.
    if (e.key !== "Tab" || !mobile || !aside.current) return
    const stops = [...aside.current.querySelectorAll<HTMLElement>("a[href], button, input")].filter(
      (el) => el.tabIndex >= 0 && !el.closest("[inert]") && getComputedStyle(el).visibility !== "hidden",
    )
    const first = stops[0]
    const last = stops[stops.length - 1]
    if (document.activeElement !== (e.shiftKey ? first : last)) return
    e.preventDefault()
    ;(e.shiftKey ? last : first)?.focus()
  }

  return (
    <>
      {/* Behind the drawer (phones) or the full sidebar opened over the page (compact mode) */}
      <div
        aria-hidden
        onClick={closeOverlay}
        className={cn(
          "fixed inset-0 bg-indigo-950/30 backdrop-blur-[2px] transition-opacity duration-300 motion-reduce:transition-none",
          mobile ? "z-[59]" : "z-[44]",
          overlay ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <button
        ref={menuButton}
        type="button"
        onClick={() => setOverlay(true)}
        aria-label={tr("Open astrology tools")}
        aria-expanded={drawerOpen}
        className="fixed bottom-5 left-5 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-indigo-950 px-5 text-sm font-medium text-white shadow-[0_14px_34px_-10px_rgba(30,27,75,0.75)] outline-none transition focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 active:scale-95 md:hidden"
      >
        <Menu aria-hidden className="h-5 w-5 text-amber-300" />
        {tr("Tools")}
      </button>

      <aside
        ref={aside}
        onKeyDown={onKeyDown}
        inert={ready && mobile && !overlay}
        role={drawerOpen ? "dialog" : undefined}
        aria-modal={drawerOpen || undefined}
        aria-label={tr("Astrology tools")}
        className={cn(
          "fixed inset-y-0 left-0 z-[60] w-[min(20rem,88vw)] shrink-0 duration-300 ease-out motion-reduce:transition-none",
          "md:sticky md:bottom-auto md:top-[var(--header-h,64px)] md:h-[calc(100dvh-var(--header-h,64px))]",
          // The server can't know the screen: until the script runs, CSS picks the usual width.
          !ready ? "md:w-[76px] min-[1536px]:w-72" : compact ? "md:w-[76px]" : "md:w-72",
          ready && (mobile ? "transition-transform" : "transition-[width]"),
          !overlay && "-translate-x-full md:translate-x-0",
          overlay ? "md:z-[45]" : "md:z-30",
          className,
        )}
      >
        <div
          className={cn(
            "absolute inset-y-0 left-0 isolate border-r border-white/70 bg-gradient-to-b from-white/90 via-[#fbf8f1]/90 to-[#efeffa]/90 shadow-[1px_0_0_rgba(30,27,75,0.06),12px_0_40px_-28px_rgba(30,27,75,0.35)] backdrop-blur-xl",
            overlay && !mobile ? "w-72 nav-in" : "w-full",
            // The rail's flyout and tooltips sit outside its edge.
            !railOnly && "overflow-hidden",
          )}
        >
          <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <div className="absolute -left-20 -top-24 h-56 w-56 rounded-full bg-amber-200/35 blur-3xl" />
            <svg viewBox="0 0 200 200" className="absolute -bottom-20 -right-24 h-72 w-72 text-indigo-900/[0.07]" fill="none" stroke="currentColor" strokeWidth="0.8">
              <circle cx="100" cy="100" r="98" />
              <circle cx="100" cy="100" r="74" />
              <circle cx="100" cy="100" r="40" />
              {Array.from({ length: 12 }, (_, i) => (
                <line key={i} x1="100" y1="2" x2="100" y2="26" transform={`rotate(${i * 30} 100 100)`} />
              ))}
            </svg>
          </div>

          {railOnly ? (
            <Rail current={current} onSearch={openSearch} onExpand={() => (device === "tablet" ? setOverlay(true) : setCollapsed(false))} />
          ) : (
            <div className="flex h-full flex-col">
              <SidebarSearch
                ref={search}
                onNavigate={closeOverlay}
                onDismiss={() => {
                  if (!mobile) closeOverlay()
                }}
                action={
                  <button
                    type="button"
                    data-close
                    aria-label={overlay ? tr("Close sidebar") : tr("Collapse sidebar")}
                    title={overlay ? tr("Close") : tr("Collapse")}
                    onClick={() => (overlay || mobile ? closeOverlay() : setCollapsed(true))}
                    className={iconButton}
                  >
                    {overlay ? <X className="h-5 w-5" strokeWidth={1.75} /> : <PanelLeftClose className="h-5 w-5" strokeWidth={1.75} />}
                  </button>
                }
              >
                <nav ref={navBox} aria-label={tr("Astrology tools")} className="nav-scroll h-full overflow-y-auto overscroll-contain px-3 pb-8">
                  {NAV_SECTIONS.map((s) => (
                    <Section
                      key={s.id}
                      section={s}
                      activeHref={s.id === currentSection ? currentHref : undefined}
                      open={openSections[s.id] ?? OPEN_BY_DEFAULT.has(s.id)}
                      onToggle={setSection}
                      onNavigate={closeOverlay}
                    />
                  ))}
                </nav>
              </SidebarSearch>
            </div>
          )}
        </div>
      </aside>
    </>
  )
}
