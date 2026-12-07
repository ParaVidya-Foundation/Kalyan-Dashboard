"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, useState, type ComponentProps } from "react"
import type OrbComponent from "./orb"

// WebGL (ogl) code and shader compilation stay out of the initial bundle and off the
// critical path: the orb loads in its own chunk once it is visible and the browser is idle.
const Orb = dynamic(() => import("./orb"), { ssr: false })

type OrbProps = ComponentProps<typeof OrbComponent>

export default function LazyOrb(props: OrbProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [show, setShow] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let idleId: number | undefined
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    const start = () => {
      if ("requestIdleCallback" in window) idleId = window.requestIdleCallback(() => setShow(true), { timeout: 2000 })
      else timeoutId = setTimeout(() => setShow(true), 300)
    }
    // A copy hidden with display:none (e.g. the desktop/mobile duplicate) never intersects,
    // so it never creates a WebGL context.
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect()
          start()
        }
      },
      { rootMargin: "200px" },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      if (idleId !== undefined) window.cancelIdleCallback(idleId)
      if (timeoutId !== undefined) clearTimeout(timeoutId)
    }
  }, [])

  return (
    <div ref={ref} className="h-full w-full">
      {show && <Orb {...props} />}
    </div>
  )
}
