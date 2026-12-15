"use client"

import type React from "react"
import { usePathname } from "next/navigation"
import { isToolPath } from "@/lib/tool-sections"
import { ToolShell } from "./tool-shell"

/**
 * Mounted once in the root layout. Wraps every tool page in the same ToolShell instance, so the
 * sidebar (scroll position, collapse state) and the chatbot stay mounted when navigating between
 * sections such as /charts → /dasha. Per-section layouts would remount the shell on each crossing.
 */
export function ToolShellGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ""
  return isToolPath(pathname) ? <ToolShell>{children}</ToolShell> : <>{children}</>
}
