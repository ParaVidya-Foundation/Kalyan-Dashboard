"use client"

import Link from "next/link"
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { m as motion } from "framer-motion"
import { ArrowRight, BookOpen } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"
import { CATEGORIES } from "@/lib/library/categories"
import { CLOSED, nextTip, placeTip, type Placement, type TipEvent, type TipState } from "@/lib/library/infotip"
import { useEntryText, useLazyLibrary } from "./library-ctx"

export const entryHref = (slug: string) => `/education/library/${slug}`

const OPEN_DELAY = 90
const CLOSE_DELAY = 160

/**
 * An astrology term with a two-level explanation. Pointing at it or focusing it shows a short
 * infotip; tapping or clicking pins it open. The tip links to the full entry.
 *
 * Outside the library's pages the entries are loaded on first use, so a page full of terms costs
 * nothing until someone points at one. An unknown slug shows as plain text once the library is in.
 */
export function Term({ slug, children, className, quiet = false }: { slug: string; children?: ReactNode; className?: string; quiet?: boolean }) {
  const [lib, ensure] = useLazyLibrary()
  const entry = lib?.bySlug.get(slug)
  const text = useEntryText(entry)
  const tr = useTr()
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [state, setState] = useState<TipState>(CLOSED)
  const [pos, setPos] = useState<Placement | null>(null)
  const { open, pinned } = state

  const clear = () => clearTimeout(timer.current)
  /** Apply an event now, or after a delay (hover intent), cancelling any pending one. */
  const send = useCallback((e: TipEvent, delay = 0) => {
    clearTimeout(timer.current)
    if (delay) timer.current = setTimeout(() => setState((s) => nextTip(s, e)), delay)
    else setState((s) => nextTip(s, e))
  }, [])
  useEffect(() => clear, [])

  const place = useCallback(() => {
    const b = button.current?.getBoundingClientRect()
    if (!b) return
    setPos(placeTip(b, { width: window.innerWidth, height: window.innerHeight }, tip.current?.offsetHeight ?? 160))
  }, [])

  useLayoutEffect(() => {
    if (!open) return setPos(null)
    place()
    // Measure again once the tip has its real height (and again when the text arrives).
    const raf = requestAnimationFrame(place)
    window.addEventListener("scroll", place, true)
    window.addEventListener("resize", place)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("scroll", place, true)
      window.removeEventListener("resize", place)
    }
  }, [open, place, entry, text.short])

  // An open tip closes on a tap or click elsewhere, or Escape.
  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      const t = e.target as Node
      if (!button.current?.contains(t) && !tip.current?.contains(t)) send({ type: "outside" })
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        send({ type: "escape" })
        button.current?.focus()
      }
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("keydown", key)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("keydown", key)
    }
  }, [open, send])

  if (lib && !entry) return <span className={className}>{children ?? slug}</span>

  const label = children ?? (entry ? text.term : slug)
  const category = entry && CATEGORIES.find((c) => c.id === entry.category)
  const hover = (pointer: string) => pointer !== "touch"

  return (
    <>
      <button
        ref={button}
        type="button"
        data-term={slug}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-describedby={open ? id : undefined}
        className={cn(
          "inline cursor-help rounded-[3px] bg-transparent p-0 text-left font-[inherit] text-inherit underline decoration-amber-500/70 decoration-dotted decoration-[1.5px] underline-offset-[3px] transition-colors duration-150",
          "hover:bg-amber-100/60 hover:text-amber-900 hover:decoration-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60",
          quiet && "decoration-stone-400/60",
          open && "bg-amber-100/70 text-amber-900 decoration-solid",
          className,
        )}
        onPointerEnter={(e) => {
          ensure()
          if (hover(e.pointerType)) send({ type: "enter", pointer: e.pointerType }, pinned ? 0 : OPEN_DELAY)
        }}
        onPointerLeave={(e) => hover(e.pointerType) && send({ type: "leave", pointer: e.pointerType }, CLOSE_DELAY)}
        onFocus={(e) => {
          ensure()
          if (e.currentTarget.matches(":focus-visible")) send({ type: "focus" })
        }}
        onBlur={(e) => !tip.current?.contains(e.relatedTarget as Node) && send({ type: "blur" }, CLOSE_DELAY)}
        onClick={() => {
          ensure()
          send({ type: "click" })
        }}
      >
        {label}
      </button>
      {open &&
        createPortal(
          <motion.div
            ref={tip}
            id={id}
            role="tooltip"
            data-infotip={slug}
            initial={{ opacity: 0, y: pos?.above ? 6 : -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}
            onPointerEnter={(e) => hover(e.pointerType) && clear()}
            onPointerLeave={(e) => hover(e.pointerType) && send({ type: "leave", pointer: e.pointerType }, CLOSE_DELAY)}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && e.relatedTarget !== button.current && send({ type: "blur" }, CLOSE_DELAY)}
            style={{ position: "fixed", top: pos?.top ?? -9999, left: pos?.left ?? 0, width: pos?.width ?? 320, visibility: pos ? "visible" : "hidden", transformOrigin: pos?.above ? "bottom center" : "top center" }}
            className="z-[1000] overflow-hidden rounded-2xl border border-amber-200/80 bg-white text-left text-sm leading-relaxed text-stone-700 shadow-[0_18px_48px_-12px_rgba(120,53,15,0.28),0_2px_6px_rgba(41,37,36,0.06)]"
          >
            <div className="h-1 bg-gradient-to-r from-amber-300 via-amber-500 to-orange-400" aria-hidden />
            {entry ? (
              <div className="p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold text-stone-900">
                    {entry.term}
                    {entry.devanagari && <span className="ml-1.5 font-normal text-stone-500" lang="sa">{entry.devanagari}</span>}
                  </p>
                  {category && <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-medium text-amber-800">{tr(category.label)}</span>}
                </div>
                {text.english && <p className="text-xs italic text-stone-500">{text.english}</p>}
                <p className="mt-1.5">{text.short}</p>
                {entry.status === "uncertain" && <p className="mt-1.5 text-xs text-amber-800">{tr("Sources disagree on parts of this.")}</p>}
                <Link
                  href={entryHref(slug)}
                  className="group mt-2.5 inline-flex items-center gap-1.5 rounded-md text-[13px] font-semibold text-amber-700 hover:text-amber-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60"
                  onClick={() => send({ type: "outside" })}
                >
                  <BookOpen className="size-3.5" aria-hidden />
                  {tr("Show more")}
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </div>
            ) : (
              <div className="space-y-2 p-3.5" aria-busy="true">
                <div className="h-4 w-1/3 animate-pulse rounded bg-stone-200" />
                <div className="h-3 w-full animate-pulse rounded bg-stone-100" />
                <div className="h-3 w-4/5 animate-pulse rounded bg-stone-100" />
              </div>
            )}
          </motion.div>,
          document.body,
        )}
    </>
  )
}
