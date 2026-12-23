"use client"

import type React from "react"
import { usePathname, useSelectedLayoutSegment } from "next/navigation"
import { NO_PAGE, isToolPath } from "@/lib/tool-sections"
import { ToolShell } from "./tool-shell"

/**
 * Mounted once in the root layout. Wraps every tool page in the same ToolShell instance, so the
 * sidebar (scroll position, collapse state) and the chatbot stay mounted when navigating between
 * sections such as /charts → /dasha. Per-section layouts would remount the shell on each crossing.
 * An address without a page (/dasha/nope) gets no shell: the server builds that answer once, for every address.
 */
export function ToolShellGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ""
  const missing = useSelectedLayoutSegment() === NO_PAGE
  return isToolPath(pathname) && !missing ? <ToolShell>{children}</ToolShell> : <>{children}</>
}
