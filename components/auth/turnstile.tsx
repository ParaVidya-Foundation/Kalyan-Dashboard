"use client"

import { useEffect, useRef } from "react"
import Script from "next/script"

/**
 * Cloudflare Turnstile bot check. Renders only when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set; the
 * token goes into a hidden `captchaToken` field and Supabase Auth verifies it (enable CAPTCHA
 * under Auth → Attack Protection with the matching secret). Without a site key this renders
 * nothing and the forms work as before.
 */
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string
  remove: (id: string) => void
  reset: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

export function Turnstile({ resetKey }: { resetKey?: unknown }) {
  const container = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const widget = useRef<string | null>(null)

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return
    let cancelled = false
    const mount = () => {
      if (cancelled || !container.current || !window.turnstile || widget.current) return
      widget.current = window.turnstile.render(container.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: "light",
        callback: (token: string) => input.current && (input.current.value = token),
        "expired-callback": () => input.current && (input.current.value = ""),
      })
    }
    const timer = window.setInterval(mount, 200)
    mount()
    return () => {
      cancelled = true
      window.clearInterval(timer)
      if (widget.current && window.turnstile) window.turnstile.remove(widget.current)
      widget.current = null
    }
  }, [])

  // A token is single-use: get a fresh one after every submission.
  useEffect(() => {
    if (widget.current && window.turnstile) window.turnstile.reset(widget.current)
    if (input.current) input.current.value = ""
  }, [resetKey])

  if (!TURNSTILE_SITE_KEY) return null
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" />
      <div ref={container} className="min-h-[65px]" />
      <input ref={input} type="hidden" name="captchaToken" />
    </>
  )
}
