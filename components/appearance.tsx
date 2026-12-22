"use client"

import { useEffect, type ReactNode } from "react"
import { MotionConfig } from "framer-motion"
import { useAuth, usePreferences } from "@/components/auth/auth-provider"
import { applyLook } from "@/lib/account/appearance"

/** Applies the reader's text size and motion to the whole site. Guests get the standard look. */
export function Appearance({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const { textSize, motion } = usePreferences()
  useEffect(() => {
    if (status !== "loading") applyLook({ textSize, motion })
  }, [status, textSize, motion])
  return <MotionConfig reducedMotion={motion === "reduced" ? "always" : "user"}>{children}</MotionConfig>
}
