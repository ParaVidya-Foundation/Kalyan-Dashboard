"use client"

import { usePathname } from "next/navigation"
import type { ReactNode } from "react"

/** Leaves the site header and footer out of full-screen flows, so nothing competes with the step. */
export function HideOnWelcome({ children }: { children: ReactNode }) {
  return usePathname() === "/welcome" ? null : children
}
