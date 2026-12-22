"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Check, Link2, PenLine } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { Btn } from "@/components/research/library/kit"
import { ReportButton, ShareButton } from "@/components/research/library/paper-actions"
import { btn } from "@/components/research/library/styles"
import { editHref } from "@/lib/blogs/types"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const body = () => document.querySelector<HTMLElement>("article .blog-text")
/** How much of the text has passed the bottom of the window, from 0 to 1. */
function share() {
  const r = body()?.getBoundingClientRect()
  return r ? Math.min(1, Math.max(0, (innerHeight - r.top) / r.height)) : 0
}

/**
 * The line along the top, and the count of real reads: only somebody who stays for a good part of the reading time, with the
 * page in front of them, and gets past the middle counts, once a day (the server and the database see to the last part).
 */
export function Progress({ id, minutes }: { id: string; minutes: number }) {
  useEffect(() => {
    const line = document.getElementById("read-line")
    let frame = 0, seconds = 0, sent = false, furthest = 0
    const draw = () => {
      frame = 0
      const now = share()
      furthest = Math.max(furthest, now)
      line?.style.setProperty("transform", `scaleX(${now})`)
    }
    const scroll = () => (frame ||= requestAnimationFrame(draw))
    draw()
    const needed = Math.min(60, Math.max(15, minutes * 15))
    const clock = setInterval(() => {
      if (document.visibilityState !== "visible" || sent) return
      if (++seconds < needed || furthest < 0.5) return
      sent = true
      clearInterval(clock)
      void fetch(`/api/blogs/${id}/read`, { method: "POST", keepalive: true }).catch(() => {})
    }, 1000)
    addEventListener("scroll", scroll, { passive: true })
    addEventListener("resize", scroll)
    return () => {
      clearInterval(clock)
      cancelAnimationFrame(frame)
      removeEventListener("scroll", scroll)
      removeEventListener("resize", scroll)
    }
  }, [id, minutes])
  return <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[55] h-1"><div id="read-line" className="h-full origin-left scale-x-0 bg-amber-600" /></div>
}

type Heading = { id: string; text: string; level: number }
/** Beside the text on wide screens; `small`: a line to open below the title. */
export function Contents({ items, small }: { items: Heading[]; small?: boolean }) {
  const tr = useTr()
  const [now, setNow] = useState("")
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setNow(e.target.id)), { rootMargin: `${-80}px 0px -70%` })
    items.forEach((h) => { const el = document.getElementById(h.id); if (el) seen.observe(el) })
    return () => seen.disconnect()
  }, [items])
  const top = Math.min(...items.map((h) => h.level))
  const list = (
    <ol className="space-y-1 text-sm">
      {items.map((h) => <li key={h.id} style={{ paddingLeft: `${(h.level - top) * 0.9}rem` }}><a href={`#${h.id}`} aria-current={now === h.id ? "location" : undefined} className={cn("block border-l-2 border-transparent py-1.5 pl-3 text-stone-600 hover:text-stone-900", now === h.id && "border-amber-600 font-medium text-stone-900")}>{h.text}</a></li>)}
    </ol>
  )
  return small ? (
    <details className="rounded-2xl border border-stone-200 px-4 lg:hidden"><summary className="flex min-h-12 cursor-pointer items-center font-semibold text-stone-900">{tr("In this article")}</summary><nav aria-label={tr("In this article")} className="pb-4">{list}</nav></details>
  ) : (
    <nav aria-label={tr("In this article")} className="sticky top-24 hidden max-h-[calc(100dvh-8rem)] overflow-y-auto lg:block"><p className="mb-3 text-sm font-semibold text-stone-900">{tr("In this article")}</p>{list}</nav>
  )
}

export function Tools({ title, id, author }: { title: string; id: string; author: string | null }) {
  const tr = useTr()
  const { user } = useAuth()
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex flex-wrap gap-2">
      {user && author && user.username === author && <Link href={editHref(id)} className={btn("plain")}><PenLine aria-hidden />{tr("Edit")}</Link>}
      <Btn tone="plain" onClick={() => void navigator.clipboard.writeText(location.origin + location.pathname).then(() => setCopied(true), () => {})}>{copied ? <Check aria-hidden /> : <Link2 aria-hidden />}{copied ? tr("Link copied") : tr("Copy link")}</Btn>
      <ShareButton title={title} />
    </div>
  )
}
export function Report({ id }: { id: string }) {
  const { user } = useAuth()
  return <ReportButton type="blog" to="/api/blogs/report" id={id} signedIn={!!user} />
}
