"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Bell as BellIcon } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { Btn, Check, When } from "@/components/research/library/kit"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { change } from "@/lib/connect/actions"
import { TITLES } from "@/lib/connect/messages"
import { NOTES, TOPICS, type BellNews, type Note, type Topic } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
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
                  <NoteText note={n} />
                </Link>
              </DropdownMenuItem>
            ))
          ) : (
            <p className="px-4 py-8 text-center text-sm text-stone-600">{news ? tr("You're up to date") : tr("Loading…")}</p>
          )}
        </div>
        <DropdownMenuItem asChild className="cursor-pointer justify-center rounded-none rounded-b-2xl border-t border-stone-200 py-3 text-sm font-medium text-amber-800 focus:bg-amber-50">
          <Link href="/notifications">{tr("See all")}</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function NoteText({ note: n }: { note: Note }) {
  const tr = useTr()
  return (
    <span className="min-w-0 flex-1">
      {!n.read && <span className="sr-only">{tr("Unread")}. </span>}
      <span className={cn("block break-words text-sm text-stone-900", !n.read && "font-semibold")}>{TITLES.includes(n.title) ? tr(n.title) : n.title}</span>
      <span className="block text-xs text-stone-600">{tr(NOTES[n.kind] ?? "Update")}, <When at={n.createdAt} /></span>
    </span>
  )
}

export function NoteList({ items }: { items: Note[] }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  return (
    <>
      <ul className="divide-y divide-stone-200">
        {items.map((n) => (
          <li key={n.id} className={cn("flex items-center gap-3 px-4 py-3 sm:px-5", !n.read && "bg-amber-50/60")}>
            <Link href={n.href} onClick={() => !n.read && void markRead(n.id)} className="min-w-0 flex-1 underline-offset-4 hover:underline"><NoteText note={n} /></Link>
            <button type="button" disabled={!!busy} onClick={() => void run("read", { p_id: n.id, p_read: !n.read })} className="min-h-11 shrink-0 px-2 text-xs font-medium text-amber-800 hover:underline">{n.read ? tr("Mark as unread") : tr("Mark as read")}</button>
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

/** What to be told about. Decisions by the editors and the team always arrive. */
export function TopicSettings({ muted }: { muted: Topic[] }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [off, setOff] = useState(muted)
  const set = async (topic: Topic, on: boolean) => {
    const next = on ? off.filter((t) => t !== topic) : [...off, topic]
    setOff(next)
    if (!(await run("mute", { p_muted: next })).ok) setOff(off)
  }
  return (
    <div>
      {(Object.keys(TOPICS) as Topic[]).map((t) => <Check key={t} checked={!off.includes(t)} disabled={!!busy} onChange={(on) => void set(t, on)}>{tr(TOPICS[t])}</Check>)}
      <p className="mt-2 text-sm text-stone-600">{tr("Decisions about your papers, projects, checks and account always arrive.")}</p>
      <Trouble error={error} />
    </div>
  )
}
