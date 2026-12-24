"use client"

import { useEffect, useRef, useState } from "react"
import { Download, X } from "lucide-react"
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist"
import { useTr } from "@/lib/i18n"
import type { FinishedReport } from "@/lib/reports/client"
import { readPdf } from "@/lib/reports/reader"
import { cn } from "@/lib/utils"

type Chapter = { title: string; page: number }

/** The finished PDF, page by page. Only pages near the screen are drawn, so a long report stays light. */
export function Preview({ file, onDownload, onClose }: { file: FinishedReport; onDownload: () => void; onClose: () => void }) {
  const tr = useTr()
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [failed, setFailed] = useState(false)
  const [page, setPage] = useState(1)

  useEffect(() => {
    const d = dialog.current
    d?.showModal()
    const { overflow } = document.documentElement.style
    document.documentElement.style.overflow = "hidden"
    return () => {
      document.documentElement.style.overflow = overflow
      d?.close()
    }
  }, [])
  useEffect(() => {
    let gone = false
    let close: (() => void) | undefined
    void (async () => {
      try {
        const task = await readPdf(file.bytes)
        close = () => void task.destroy()
        if (gone) return close()
        const doc = await task.promise
        const outline = (await doc.getOutline()) ?? []
        const found = await Promise.all(outline.map(async (o) => ({ title: o.title, page: Array.isArray(o.dest) ? (await doc.getPageIndex(o.dest[0])) + 1 : 1 })))
        if (gone) return
        setPdf(doc)
        setChapters(found)
      } catch {
        if (!gone) setFailed(true)
      }
    })()
    return () => {
      gone = true
      close?.()
    }
  }, [file])

  const go = (n: number) => list.current?.querySelector(`[data-page="${n}"]`)?.scrollIntoView({ block: "start" })
  const at = chapters.findLastIndex((c) => c.page <= page)
  const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-amber-400"
  return (
    <dialog ref={dialog} aria-labelledby="preview-title" onClose={onClose} className="m-auto h-[calc(100dvh-1rem)] max-h-none w-[min(72rem,calc(100vw-1rem))] max-w-none overflow-hidden rounded-3xl bg-stone-900 p-0 font-inter text-white outline-none backdrop:bg-stone-950/60 backdrop:backdrop-blur-sm motion-safe:animate-[rise_.3s_cubic-bezier(.16,1,.3,1)]">
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 border-b border-white/10 px-3 py-2 sm:px-5">
          <h2 id="preview-title" className="min-w-0 flex-1 truncate font-inter text-sm font-semibold sm:text-base">{file.fileName}</h2>
          <span className="tabular-nums text-sm text-stone-300" aria-live="off">{page} / {pdf?.numPages ?? file.pages}</span>
          <button type="button" onClick={onDownload} className={cn(button, "bg-amber-400 text-stone-900 hover:bg-amber-300")}><Download aria-hidden className="size-4" /><span className="max-sm:sr-only">{tr("Download")}</span></button>
          <button type="button" onClick={() => dialog.current?.close()} aria-label={tr("Close")} className={cn(button, "w-11 px-0 text-stone-300 hover:bg-white/10 hover:text-white")}><X aria-hidden className="size-5" /></button>
        </header>
        <div className="flex min-h-0 flex-1">
          {chapters.length > 0 && (
            <nav aria-label={tr("Contents")} className="hidden w-64 shrink-0 overflow-y-auto border-r border-white/10 p-3 [scrollbar-width:thin] lg:block">
              <ol className="space-y-0.5 text-sm">
                {chapters.map((c, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => go(c.page)} aria-current={i === at || undefined} className={cn("flex w-full items-baseline justify-between gap-3 rounded-lg px-3 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-amber-400", i === at ? "bg-white/15 text-white" : "text-stone-300 hover:bg-white/10 hover:text-white")}>
                      <span>{c.title}</span><span className="tabular-nums text-xs text-stone-400">{c.page}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div ref={list} tabIndex={0} aria-label={tr("Pages")} role="region" className="min-w-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400 sm:px-8">
            {failed ? (
              <p role="alert" className="mx-auto mt-24 max-w-sm text-center text-stone-200">{tr("The preview couldn't be shown in this browser. You can still download the report.")}</p>
            ) : (
              <div className="mx-auto max-w-[46rem] space-y-4">
                {Array.from({ length: pdf?.numPages ?? 1 }, (_, i) => <Sheet key={i} pdf={pdf} n={i + 1} root={list} onSeen={setPage} />)}
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  )
}

function Sheet({ pdf, n, root, onSeen }: { pdf: PDFDocumentProxy | null; n: number; root: React.RefObject<HTMLDivElement | null>; onSeen: (n: number) => void }) {
  const tr = useTr()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(false)
  const [drawn, setDrawn] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el || !pdf) return
    const load = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: root.current, rootMargin: "120% 0%" })
    // The page that crosses the upper middle of the window is the one being read.
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && onSeen(n), { root: root.current, rootMargin: "-40% 0% -59% 0%" })
    load.observe(el)
    seen.observe(el)
    return () => {
      load.disconnect()
      seen.disconnect()
    }
  }, [pdf, n, root, onSeen])
  useEffect(() => {
    if (!near || !pdf) return setDrawn(false)
    let task: ReturnType<PDFPageProxy["render"]> | undefined
    let gone = false
    void (async () => {
      const page = await pdf.getPage(n)
      const c = canvas.current
      if (gone || !c) return
      const viewport = page.getViewport({ scale: (c.clientWidth / page.getViewport({ scale: 1 }).width) * Math.min(2, devicePixelRatio || 1) })
      c.width = Math.round(viewport.width)
      c.height = Math.round(viewport.height)
      task = page.render({ canvas: c, viewport })
      await task.promise
      if (!gone) setDrawn(true)
      // Closing the preview or scrolling on stops the drawing.
    })().catch(() => undefined)
    return () => {
      gone = true
      task?.cancel()
    }
  }, [near, pdf, n])
  return (
    <div ref={box} data-page={n} className="relative aspect-[595.28/841.89] w-full scroll-mt-4 overflow-hidden rounded-sm bg-[#FFFEFA] shadow-2xl">
      {near && <canvas ref={canvas} role="img" aria-label={tr("Page {n}", { n })} className={cn("size-full transition-opacity duration-300", drawn ? "opacity-100" : "opacity-0")} />}
      {!drawn && <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-amber-50 to-[#FFFEFA] motion-safe:animate-pulse" />}
    </div>
  )
}
