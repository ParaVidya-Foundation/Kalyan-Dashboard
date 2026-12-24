"use client"

import { useEffect, type RefObject } from "react"

/**
 * Endless background motion that runs in the browser's own animation engine and rests while its element is
 * out of view. Each part is one animation: its frames, and either one easing for the round or one per step.
 */
export type Ambient = { frames: PropertyIndexedKeyframes; seconds: number; easing?: string }

export function useAmbient(ref: RefObject<HTMLElement | null>, parts: Ambient[]) {
  useEffect(() => {
    const el = ref.current
    if (!el?.animate) return
    const running = parts.map(({ frames, seconds, easing }) => el.animate(frames, { duration: seconds * 1000, iterations: Infinity, easing }))
    running.forEach((a) => a.pause())
    const seen = new IntersectionObserver((entries) => {
      const visible = entries[entries.length - 1].isIntersecting
      running.forEach((a) => (visible ? a.play() : a.pause()))
    })
    seen.observe(el)
    return () => {
      seen.disconnect()
      running.forEach((a) => a.cancel())
    }
  }, [ref, parts])
}
