"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, FileText, Image as Picture, Loader2, LockKeyhole, Maximize, Minimize, ZoomIn, ZoomOut } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { change } from "@/lib/research/actions"
import { FREE_PAGES } from "@/lib/research/types"
import { Btn, useSignIn } from "./kit"
import { btn, CARD, INPUT } from "./styles"

const WIDTHS = ["w-full max-w-xl", "w-full max-w-3xl", "w-[150%] max-w-none sm:w-[125%]", "w-[200%] max-w-none sm:w-[160%]"]

export function PaperHead({ title }: { title: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-stone-200 bg-white px-5 py-3.5">
      <div className="min-w-0"><p className="truncate font-semibold text-stone-900">{title}</p><p className="text-xs text-stone-600">KALYAN Research • PDF</p></div>
      <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-medium text-violet-800">PDF</span>
    </div>
  )
}

type Loaded = { text: string; width: number; height: number }
type View = { page: number; state: "loading" | "ready" | "sign-in" | "account" | "error"; data?: Loaded }
type Props = {
  paper: string
  pages: number
  title: string
  path: string
  start?: number
  /** Where this person stopped last time. */
  resume?: number | null
  /** An earlier published version. */
  no?: number
  /** The id of an unpublished file, for authors, reviewers and editors. */
  version?: string
  signedIn: boolean
}

/**
 * One page at a time, as a picture or as text. The limit for guests isn't here: the server
 * refuses page 3 without an account, and this only shows what it answered.
 */
export function Reader({ paper, pages, title, path, start = 1, resume = null, no, version, signedIn }: Props) {
  const tr = useTr()
  const [page, setPage] = useState(Math.min(Math.max(start, 1), pages))
  const [view, setView] = useState<View>({ page, state: "loading" })
  const [mode, setMode] = useState<"picture" | "text">("picture")
  const [zoom, setZoom] = useState(1)
  const [full, setFull] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const cache = useRef(new Map<number, Loaded>())
  const top = useRef<HTMLDivElement>(null)
  const which = version ? `version=${version}` : no ? `no=${no}` : ""
  const source = useCallback((n: number, image = false) => `/api/research/papers/${paper}/pages/${n}?${image ? "image=1&" : ""}${which}`, [paper, which])
  const address = (n: number) => `${path}?${no ? `v=${no}&` : ""}page=${n}#read`
  const { ask, dialog } = useSignIn("Sign in to keep reading", "Accounts are free. You'll come back to this page of the paper.", address(page))

  useEffect(() => {
    const known = cache.current.get(page)
    if (known) return setView({ page, state: "ready", data: known })
    const stop = new AbortController()
    setView({ page, state: "loading" })
    fetch(source(page), { signal: stop.signal })
      .then(async (response) => {
        const body = await response.json()
        if (!response.ok) return setView({ page, state: body.needs === "sign-in" || body.needs === "account" ? body.needs : "error" })
        cache.current.set(page, body)
        setView({ page, state: "ready", data: body })
      })
      .catch(() => stop.signal.aborted || setView({ page, state: "error" }))
    return () => stop.abort()
    // Asked again once the reader has signed in.
  }, [page, source, attempt, signedIn])

  useEffect(() => {
    const changed = () => setFull(!!top.current && document.fullscreenElement === top.current)
    document.addEventListener("fullscreenchange", changed)
    return () => document.removeEventListener("fullscreenchange", changed)
  }, [])

  // The page streams in, so the browser may have looked for #read before it was there.
  useEffect(() => {
    if (window.location.hash === "#read") top.current?.scrollIntoView({ block: "start" })
  }, [])

  const ready = view.page === page && view.state === "ready"
  useEffect(() => {
    if (!ready) return
    if (signedIn && !version && !no) void change("progress", { p_paper: paper, p_page: page }).catch(() => {})
    // Have the next page ready, if this person may read it.
    if (page < pages && (signedIn || page < FREE_PAGES)) new Image().src = source(page + 1, true)
  }, [ready, page, pages, paper, signedIn, version, no, source])

  const go = (n: number) => {
    if (!(n >= 1 && n <= pages) || n === page) return
    setPage(n)
    if (!version) window.history.replaceState(null, "", address(n))
    top.current?.scrollIntoView({ block: "start" })
  }

  const tool =
    "inline-flex size-11 items-center justify-center rounded-full text-stone-800 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 disabled:opacity-35 [&_svg]:size-5 [&_svg]:shrink-0"
  return (
    <div
      ref={top}
      role="region"
      aria-label={tr("Read the paper")}
      className={`${CARD} scroll-mt-20 shadow-sm ${full ? "overflow-y-auto rounded-none" : "overflow-clip"}`}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).closest("input, dialog")) return
        if (e.key === "ArrowRight") go(page + 1)
        if (e.key === "ArrowLeft") go(page - 1)
      }}
    >
      {!version && <PaperHead title={title} />}
      <div className={cn("sticky z-10 flex items-center justify-between gap-1 border-b border-stone-200 bg-white px-1 py-1.5 sm:px-2", full ? "top-0" : "top-14 md:top-16")}>
        <div className="flex items-center">
          <button type="button" className={tool} onClick={() => go(page - 1)} disabled={page <= 1} aria-label={tr("Previous page")}><ChevronLeft aria-hidden /></button>
          <form
            className="flex items-center gap-1.5 text-sm text-stone-700"
            onSubmit={(e) => {
              e.preventDefault()
              go(Number(new FormData(e.currentTarget).get("page")))
            }}
          >
            <input key={page} name="page" inputMode="numeric" defaultValue={page} aria-label={tr("Go to page")} className={cn(INPUT, "w-12 px-1 py-2 text-center")} />
            <span className="whitespace-nowrap">/ {pages}</span>
          </form>
          <button type="button" className={tool} onClick={() => go(page + 1)} disabled={page >= pages} aria-label={tr("Next page")}><ChevronRight aria-hidden /></button>
        </div>
        <div className="flex items-center">
          {mode === "picture" && (
            <>
              <button type="button" className={`${tool} max-sm:hidden`} onClick={() => setZoom(zoom - 1)} disabled={zoom === 0} aria-label={tr("Smaller page")}><ZoomOut aria-hidden /></button>
              <button type="button" className={tool} onClick={() => setZoom(zoom + 1 < WIDTHS.length ? zoom + 1 : 1)} aria-label={tr("Larger page")}><ZoomIn aria-hidden /></button>
            </>
          )}
          <button type="button" className={`${tool} w-auto gap-2 px-3 text-sm font-medium`} onClick={() => setMode(mode === "picture" ? "text" : "picture")}>
            {mode === "picture" ? <FileText aria-hidden /> : <Picture aria-hidden />}
            <span className="max-sm:sr-only">{mode === "picture" ? tr("Text view") : tr("Page view")}</span>
          </button>
          <button type="button" className={`${tool} max-sm:hidden`} onClick={() => void (full ? document.exitFullscreen() : top.current?.requestFullscreen?.())} aria-label={full ? tr("Leave full screen") : tr("Full screen")}>{full ? <Minimize aria-hidden /> : <Maximize aria-hidden />}</button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">{ready ? tr("Page {n} of {total}", { n: page, total: pages }) : ""}</p>

      {!!resume && resume > 1 && resume <= pages && page === 1 && start === 1 && (
        <button type="button" onClick={() => go(resume)} className="block w-full border-b border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm font-semibold text-amber-900 hover:bg-amber-100">{tr("Continue from page {n}", { n: resume })}</button>
      )}

      <div className="min-h-[60vh] bg-stone-100">
        {view.state === "loading" || view.page !== page ? (
          <div className="flex min-h-[60vh] items-center justify-center text-stone-600"><Loader2 className="size-6 animate-spin" role="img" aria-label={tr("Loading…")} /></div>
        ) : view.state === "ready" && view.data ? (
          mode === "picture" ? (
            <div className="overflow-x-auto p-2 sm:p-6" tabIndex={zoom > 1 ? 0 : undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element -- private and checked on every request, so it can't go through the image optimiser */}
              <img
                key={page}
                src={source(page, true)}
                alt={tr("Page {n} of {name}. Use the text view to read it with a screen reader.", { n: page, name: title })}
                width={view.data.width}
                height={view.data.height}
                className={`mx-auto h-auto bg-white shadow-sm ${WIDTHS[zoom]}`}
              />
            </div>
          ) : (
            <div className="mx-auto min-h-[60vh] max-w-3xl whitespace-pre-wrap break-words bg-white px-5 py-8 text-base leading-relaxed text-stone-900 sm:px-10">
              {view.data.text || tr("This page has no text layer. It may be a scan or a picture.")}
            </div>
          )
        ) : view.state === "sign-in" ? (
          <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-6 py-12 text-center">
            <LockKeyhole className="size-8 text-amber-700" aria-hidden />
            <h3 className="font-playfair text-2xl font-semibold text-stone-900">{tr("Sign in to keep reading")}</h3>
            <p className="text-stone-700">{tr("The first two pages are open to everyone. The rest is free with an account, and you'll continue on page {n}.", { n: page })}</p>
            <Btn onClick={() => ask()}>{tr("Sign in or create an account")}</Btn>
            <button type="button" onClick={() => go(FREE_PAGES)} className="min-h-11 text-sm font-medium text-stone-700 underline underline-offset-4">{tr("Back to page {n}", { n: FREE_PAGES })}</button>
          </div>
        ) : (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center text-stone-700">
            <p>{view.state === "account" ? tr("This account can't open the full paper.") : tr("This page couldn't be loaded.")}</p>
            {view.state === "error" && <Btn tone="plain" onClick={() => setAttempt((n) => n + 1)}>{tr("Try again")}</Btn>}
          </div>
        )}
      </div>
      {ready && pages > 1 && (
        <div className="flex justify-between gap-3 border-t border-stone-200 p-3">
          <button type="button" className={btn("plain")} disabled={page <= 1} onClick={() => go(page - 1)}><ChevronLeft aria-hidden />{tr("Previous")}</button>
          <button type="button" className={btn()} disabled={page >= pages} onClick={() => go(page + 1)}>{tr("Next")}<ChevronRight aria-hidden /></button>
        </div>
      )}
      {dialog}
    </div>
  )
}
