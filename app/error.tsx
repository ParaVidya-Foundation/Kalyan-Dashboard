"use client"

import { useEffect } from "react"
import Link from "next/link"
import { useTr } from "@/lib/i18n"

/**
 * Route-level error boundary. A page that throws shows this in place of its content;
 * the header (and, for tool pages, the sidebar and chatbot) keep working, so the user
 * can retry or navigate elsewhere without a full reload.
 */
export default function RouteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const tr = useTr()
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <section role="alert" className="flex min-h-[50vh] flex-col items-center justify-center gap-4 rounded-3xl border border-gray-200/70 bg-white px-6 py-12 text-center">
      <h1 className="text-2xl font-semibold text-gray-900">{tr("Something went wrong on this page")}</h1>
      <p className="max-w-md text-sm text-gray-600">{tr("An unexpected error occurred.")}</p>
      {error.digest && <p className="text-xs text-gray-500">{error.digest}</p>}
      <div className="flex gap-3">
        <button onClick={reset} className="rounded-full bg-gray-900 px-5 py-2 text-sm font-medium text-white hover:bg-gray-800">
          {tr("Try again")}
        </button>
        <Link href="/dashboard" className="rounded-full border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
          {tr("Go to dashboard")}
        </Link>
      </div>
    </section>
  )
}
