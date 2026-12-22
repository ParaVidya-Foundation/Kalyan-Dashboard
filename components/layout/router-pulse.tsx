"use client"

import { Suspense, useEffect, useState } from "react"
import { usePathname, useSearchParams } from "next/navigation"
import { useTr } from "@/lib/i18n"

/**
 * Keeps page changes moving, and shows that one is on its way.
 *
 * Next 15.5 hands React each new page as a promise. In production builds React sometimes misses the
 * moment it is ready: the data has arrived, but the old page stays until something else on it changes
 * (measured: about one router.refresh() in ten). Any state change makes React look again, so this
 * component changes its own small state while a page is awaited and right after its data has arrived.
 * It draws nothing but the progress line, so that costs next to nothing.
 */
export function RouterPulse() {
  return <Suspense fallback={null}><Pulse /></Suspense>
}

/** After the data has arrived. */
const AFTER = [0, 60, 250, 800, 2000, 4500]
const GIVE_UP = 15_000

function Pulse() {
  const tr = useTr()
  const at = `${usePathname()}?${useSearchParams()}`
  const [, tick] = useState(0)
  const [going, setGoing] = useState(false)

  useEffect(() => setGoing(false), [at])

  useEffect(() => {
    let timers: number[] = []
    const beat = () => tick((n) => n + 1)
    const seen = typeof PerformanceObserver === "undefined" ? null : new PerformanceObserver((list) => {
      const mine = list.getEntries().some((e) => (e as PerformanceResourceTiming).initiatorType === "fetch" && e.name.startsWith(location.origin) && !e.name.includes("/api/"))
      if (!mine) return
      timers.forEach(window.clearTimeout)
      timers = AFTER.map((ms) => window.setTimeout(beat, ms))
    })
    seen?.observe({ type: "resource" })
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a")
      if (!a?.href || !e.defaultPrevented || a.target === "_blank") return
      const to = new URL(a.href)
      if (to.origin === location.origin && to.pathname + to.search !== location.pathname + location.search) setGoing(true)
    }
    // After Next's own handler, which prevents the browser's page load for links it follows itself.
    window.addEventListener("click", click)
    return () => {
      seen?.disconnect()
      timers.forEach(window.clearTimeout)
      window.removeEventListener("click", click)
    }
  }, [])

  useEffect(() => {
    if (!going) return
    const beat = window.setInterval(() => tick((n) => n + 1), 200)
    const stop = window.setTimeout(() => setGoing(false), GIVE_UP)
    return () => (window.clearInterval(beat), window.clearTimeout(stop))
  }, [going])

  if (!going) return null
  return <div role="progressbar" aria-label={tr("Loading page")} className="route-progress" />
}
