import type { Metadata } from "next"
import { NotFoundPage } from "@/components/not-found"

/**
 * Every address that doesn't exist, and every page that calls notFound(). Next.js answers these with
 * status 404. Sign-in redirects (middleware.ts) and errors (error.tsx) never end up here.
 */
export const metadata: Metadata = { title: "Page not found", description: "There is no page at this address.", robots: { index: false, follow: true, googleBot: { index: false, follow: true } } }

export default function NotFound() {
  return <NotFoundPage />
}
