"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Bell as BellIcon, CalendarDays, Clock, ShieldCheck, Sparkles, Users } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { Btn, When } from "@/components/research/library/kit"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { change } from "@/lib/connect/actions"
import { TITLES } from "@/lib/connect/messages"
import { NOTES, type BellNews, type Note } from "@/lib/connect/types"
import { useLocale, useTr } from "@/lib/i18n"
import { intlTag } from "@/lib/i18n/translate"
import { writeText } from "@/lib/notices/text"
import { AREAS, NOTICE_KINDS, type Area, type Line } from "@/lib/notices/types"
import { cn } from "@/lib/utils"
import { Trouble, useConnect } from "./kit"
import { useLive } from "./live"
import { isProfilePath } from "@/lib/usernames"

const PERIOD = 120_000
const markRead = (id: number | null) => change("read", { p_id: id, p_read: true }).catch(() => null)

/**
 * The bell of the header. It asks for news when the page opens, when the reader comes back to it and
 * whenever the live stream (./live) says something changed; every two minutes as well, in case the
 * stream isn't available.
 */
export function Bell() {
  const tr = useTr()
  const { status } = useAuth()
  const pathname = usePathname()
  const [news, setNews] = useState<BellNews | null>(null)
  const last = useRef(0)
  const load = useCallback(async (atMostEvery = 0) => {
    if (document.hidden || Date.now() - last.current < atMostEvery) return
    last.current = Date.now()
    const fresh = await fetch("/api/notifications", { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<BellNews>) : null), () => null)
    if (fresh) setNews(fresh)
    // Where the live stream is missing, this shows what was just being worked out.
    if (fresh?.more) window.setTimeout(() => void load(), 4000)
  }, [])
  const signedIn = status === "signed-in"
  const router = useRouter()
  useLive((event) => {
    if (event === "bell") void load()
    // Pages that show follows or notifications show the new state without a reload.
    if (event === "network" ? /^\/(people|network|profile)/.test(pathname) || isProfilePath(pathname.replace(/\/network$/, "")) : pathname.startsWith("/notifications")) router.refresh()
  }, signedIn)
  useEffect(() => {
    if (!signedIn) return
    const back = () => void load(15_000)
    const timer = window.setInterval(() => void load(), PERIOD)
    document.addEventListener("visibilitychange", back)
    return () => (window.clearInterval(timer), document.removeEventListener("visibilitychange", back))
  }, [signedIn, load])
  // Moving to another page often is the reading of a notification.
  useEffect(() => {
    if (signedIn) void load(/^\/(network|notifications)/.test(pathname) ? 0 : 15_000)
  }, [signedIn, pathname, load])
  if (!signedIn) return null
  const unread = news?.unread ?? 0
  const open = (n: Note) => {
    if (n.read) return
    setNews((v) => v && { unread: Math.max(v.unread - 1, 0), items: v.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)) })
    void markRead(n.id)
  }
  return (
    <DropdownMenu modal={false} onOpenChange={(on) => on && void load()}>
      <DropdownMenuTrigger aria-label={unread ? tr("Notifications, {n} unread", { n: unread }) : tr("Notifications")} className="relative inline-flex size-9 shrink-0 items-center justify-center rounded-full text-gray-800 outline-none transition hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-amber-500 dark:text-gray-100">
        <BellIcon className="size-5" aria-hidden />
        {unread > 0 && <span aria-hidden className="absolute -right-0.5 -top-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-amber-700 px-1 text-[11px] font-semibold leading-[18px] text-white">{unread > 99 ? "99+" : unread}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-amber-100 bg-white p-0 font-inter shadow-xl">
        <div className="flex items-center justify-between border-b border-stone-200 py-1.5 pl-4 pr-2">
          <p className="text-sm font-semibold text-stone-900">{tr("Notifications")}</p>
          {unread > 0 && <button type="button" className="min-h-10 rounded-full px-3 text-xs font-medium text-amber-800 hover:bg-amber-50" onClick={() => (setNews((v) => v && { unread: 0, items: v.items.map((x) => ({ ...x, read: true })) }), void markRead(null))}>{tr("Mark all as read")}</button>}
        </div>
        <div className="max-h-[min(24rem,60vh)] overflow-y-auto py-1">
          {news?.items.length ? (
            news.items.map((n) => (
              <DropdownMenuItem key={n.id} asChild className="cursor-pointer rounded-none px-4 py-2.5 focus:bg-amber-50">
                <Link href={n.href} onClick={() => open(n)} className="flex items-start gap-2.5">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-amber-600")} />
                  <NoteText note={n} compact />
                </Link>
              </DropdownMenuItem>
            ))
          ) : (
            <p className="px-4 py-8 text-center text-sm text-stone-600">{news ? tr("You're up to date") : tr("Loading…")}</p>
          )}
        </div>
        <div className="grid grid-cols-3 border-t border-stone-200">
          {([["/notifications", "See all"], ["/notifications/reminders", "Reminders"], ["/settings/notifications", "Settings"]] as const).map(([href, label]) => (
            <DropdownMenuItem key={href} asChild className="cursor-pointer justify-center rounded-none px-2 py-3 text-center text-sm font-medium text-amber-800 focus:bg-amber-50">
              <Link href={href}>{tr(label)}</Link>
            </DropdownMenuItem>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

const ICONS: Record<Area, typeof BellIcon> = { calendar: CalendarDays, personal: Sparkles, reminders: Clock, work: Users, account: ShieldCheck }
const AREA_OF: Record<string, Area> = { cal: "calendar", own: "personal", reminder: "reminders", security: "account" }

function NoteText({ note: n, compact }: { note: Note; compact?: boolean }) {
  const tr = useTr()
  const tag = intlTag(useLocale(), "en-GB")
  const { data } = n
  const write = (t: Line) => writeText(t, data!.tz, tr, tag, data!.date)
  const title = data?.t ? writeText(data.t, data.tz, tr, tag, data.date) : TITLES.includes(n.title) ? tr(n.title) : n.title
  const Icon = ICONS[AREA_OF[n.kind.split("_")[0]] ?? "work"]
  const lines = data?.lines ?? []
  const label = tr(NOTICE_KINDS[n.kind] ?? NOTES[n.kind] ?? "Update")
  if (data)
    return (
      <span className="min-w-0 flex-1">
        {!n.read && <span className="sr-only">{tr("Unread")}. </span>}
        <span className="flex items-center gap-1.5 text-xs text-stone-600">
          <Icon className="size-3.5 shrink-0 text-amber-700" aria-hidden />
          <span>{label}, <When at={n.createdAt} /></span>
          {n.priority === 2 && <span className="rounded-full bg-amber-100 px-2 py-px font-medium text-amber-900">{tr("Important")}</span>}
        </span>
        <span className={cn("block break-words text-sm text-stone-900", !n.read && "font-semibold")}>{title}</span>
        {compact ? lines.length > 0 && <span className="line-clamp-2 text-xs text-stone-600">{lines.slice(0, 3).map(write).join(" · ")}</span> : <Lines lines={lines} write={write} place={data.place} />}
      </span>
    )
  return (
    <span className="min-w-0 flex-1">
      {!n.read && <span className="sr-only">{tr("Unread")}. </span>}
      <span className={cn("block break-words text-sm text-stone-900", !n.read && "font-semibold")}>{title}</span>
      <span className="block text-xs text-stone-600">{label}, <When at={n.createdAt} /></span>
    </span>
  )
}

/** What is measured or fixed by the calendar, and apart from it what tradition says. */
function Lines({ lines, write, place }: { lines: Line[]; write: (l: Line) => string; place?: string }) {
  const tr = useTr()
  return (
    <span className="mt-1.5 grid gap-x-6 gap-y-2 text-sm text-stone-700 no-underline sm:grid-cols-2">
      {([["own", ""], ["sky", "Astronomy and calendar"], ["tradition", "Tradition"]] as const).map(([n, name]) => {
        const some = lines.filter((l) => l.n === n)
        return some.length > 0 && (
          <span key={n} className="block min-w-0">
            {name && <span className="block text-xs font-medium text-stone-500">{tr(name)}{n === "sky" && place && ` · ${place}`}</span>}
            {some.map((l, i) => <span key={i} className="block break-words">{write(l)}</span>)}
          </span>
        )
      })}
    </span>
  )
}

/** The filter of the history: links, so that it works without waiting and can be kept as a bookmark. */
export function Areas({ area, unread }: { area: Area | null; unread: boolean }) {
  const tr = useTr()
  const to = (a: Area | null, u: boolean) => `/notifications${a || u ? "?" : ""}${[a && `area=${a}`, u && ["show", "unread"].join("=")].filter(Boolean).join("&")}`
  const chip = (on: boolean) => cn("inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600", on ? "border-stone-900 bg-stone-900 text-white" : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50")
  return (
    <nav aria-label={tr("Notifications")} className="flex flex-wrap gap-2">
      <Link href={to(null, unread)} aria-current={area ? undefined : "true"} className={chip(!area)}>{tr("All")}</Link>
      {(Object.keys(AREAS) as Area[]).map((a) => <Link key={a} href={to(a, unread)} aria-current={area === a ? "true" : undefined} className={chip(area === a)}>{tr(AREAS[a])}</Link>)}
      <Link href={to(area, !unread)} role="switch" aria-checked={unread} className={cn(chip(unread), "sm:ml-auto")}>{tr("Unread only")}</Link>
    </nav>
  )
}

export function NoteList({ items }: { items: Note[] }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  return (
    <>
      <ul className="divide-y divide-stone-200">
        {items.map((n) => (
          <li key={n.id} className={cn("flex flex-col gap-x-3 px-4 py-3 sm:flex-row sm:items-start sm:px-5", !n.read && "bg-amber-50/60")}>
            <Link href={n.href} onClick={() => !n.read && void markRead(n.id)} className="min-w-0 flex-1 rounded-lg focus-visible:outline-2 focus-visible:outline-amber-600"><NoteText note={n} /></Link>
            <button type="button" disabled={!!busy} onClick={() => void run("read", { p_id: n.id, p_read: !n.read })} className="min-h-11 shrink-0 self-start text-xs font-medium text-amber-800 hover:underline sm:px-2">{n.read ? tr("Mark as unread") : tr("Mark as read")}</button>
          </li>
        ))}
      </ul>
      <Trouble error={error} />
    </>
  )
}

export function MarkAll() {
  const tr = useTr()
  const { run, busy } = useConnect()
  return <Btn tone="plain" busy={!!busy} onClick={() => void run("read", { p_id: null, p_read: true }, "read")}>{tr("Mark all as read")}</Btn>
}
