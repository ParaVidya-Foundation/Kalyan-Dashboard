"use client"

import type React from "react"
import { useEffect } from "react"
import dynamic from "next/dynamic"
import { usePathname, useSelectedLayoutSegment } from "next/navigation"
import { NO_PAGE, isToolPath } from "@/lib/tool-sections"

const load = () => import("./tool-shell")
/** In a file of its own: the sidebar, the chatbot and the chart drawings are not part of the other pages. */
const ToolShell = dynamic(() => load().then((m) => m.ToolShell))

/**
 * Mounted once in the root layout. Wraps every tool page in the same ToolShell instance, so the
 * sidebar (scroll position, collapse state) and the chatbot stay mounted when navigating between
 * sections such as /charts → /dasha. Per-section layouts would remount the shell on each crossing.
 * An address without a page (/dasha/nope) gets no shell: the server builds that answer once, for every address.
 */
export function ToolShellGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ""
  const missing = useSelectedLayoutSegment() === NO_PAGE
  // Fetched once any page has settled, so that the way to a tool stays as short as it was.
  useEffect(() => {
    if (!("requestIdleCallback" in window)) return
    const idle = window.requestIdleCallback(() => void load().catch(() => {}), { timeout: 5000 })
    return () => window.cancelIdleCallback(idle)
  }, [])
  return isToolPath(pathname) && !missing ? <ToolShell>{children}</ToolShell> : <>{children}</>
}
