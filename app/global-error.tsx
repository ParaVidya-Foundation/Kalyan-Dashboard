"use client"

import { useEffect } from "react"

/**
 * Shown when the page frame itself fails, so it can rely on nothing from the site:
 * no styles, no translations, no header.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  const button = { borderRadius: 999, paddingBlock: 10, paddingInline: 20, fontSize: 14, cursor: "pointer", textDecoration: "none" }
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#fffaf0", color: "#1f2937", fontFamily: "system-ui, sans-serif" }}>
        <title>Something went wrong | Kalyan</title>
        <main role="alert" style={{ padding: 24, textAlign: "center", maxWidth: 440 }}>
          <h1 style={{ fontSize: 24 }}>Something went wrong</h1>
          <p style={{ lineHeight: 1.6 }}>Kalyan could not open this page. Your saved work is safe. Please try again.</p>
          {error.digest && <p style={{ fontSize: 12, color: "#4b5563" }}>Reference: {error.digest}</p>}
          <button onClick={reset} style={{ ...button, border: 0, background: "#1f2937", color: "#fff", marginRight: 12 }}>
            Try again
          </button>
          {/* A full page load on purpose: the running app is what failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" style={{ ...button, border: "1px solid #9ca3af", color: "#1f2937" }}>Go to home</a>
        </main>
      </body>
    </html>
  )
}
