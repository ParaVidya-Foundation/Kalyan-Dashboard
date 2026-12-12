import type { Metadata } from "next"
import type { ReactNode } from "react"

// Auth pages are personal and transient: keep them out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-[70vh] bg-gradient-to-b from-amber-50/40 to-transparent">{children}</div>
}
