"use client"

import { useEffect, useRef, useState, type MouseEvent } from "react"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import { OAUTH_CHANNEL, OAUTH_NAMES, oauthHref, type OAuthNews, type OAuthProvider } from "@/lib/auth/oauth"
import { cn } from "@/lib/utils"
import { Tx, useTr } from "@/lib/i18n"
import { FormMessage } from "./form-parts"

type Props = {
  next: string
  /** Asked from the server when left out (pages that are the same for everybody can't know). */
  providers?: OAuthProvider[]
  from?: "signup"
  error?: string
  /** Set by a page that must stay as it is: the provider then opens in a window of its own. */
  onSignedIn?: () => void
  /** That window was blocked, so this page is about to be left. */
  onLeave?: () => void
  /** The buttons alone, without the terms and "or with your email". */
  bare?: boolean
}

/** "Continue with Google / Facebook", for new and existing accounts alike. Shows nothing until a provider is switched on. */
export function OAuthButtons({ next, providers: given, from, error: initialError, onSignedIn, onLeave, bare }: Props) {
  const tr = useTr()
  const [asked, setAsked] = useState<OAuthProvider[]>([])
  const providers = given ?? asked
  const [busy, setBusy] = useState<OAuthProvider | null>(null)
  const [error, setError] = useState(initialError)
  const signedIn = useRef(onSignedIn)
  useEffect(() => {
    signedIn.current = onSignedIn
  })

  const ask = !given
  useEffect(() => {
    if (!ask) return
    const stop = new AbortController()
    fetch("/api/auth/providers", { signal: stop.signal })
      .then((r) => (r.ok ? r.json() : { providers: [] }))
      .then((body: { providers: OAuthProvider[] }) => setAsked(body.providers))
      .catch(() => {})
    return () => stop.abort()
  }, [ask])

  // Coming back without finishing (Back button, or the window was closed) makes the buttons usable again.
  useEffect(() => {
    const reset = () => setBusy(null)
    window.addEventListener("pageshow", reset)
    window.addEventListener("focus", reset)
    return () => {
      window.removeEventListener("pageshow", reset)
      window.removeEventListener("focus", reset)
    }
  }, [])

  const stays = !!onSignedIn
  useEffect(() => {
    if (!stays || typeof BroadcastChannel === "undefined") return
    const channel = new BroadcastChannel(OAUTH_CHANNEL)
    channel.onmessage = ({ data }: MessageEvent<OAuthNews>) => {
      setBusy(null)
      if (data.ok) signedIn.current?.()
      else setError(data.error)
    }
    return () => channel.close()
  }, [stays])

  function start(event: MouseEvent, provider: OAuthProvider) {
    // Ctrl-click and the like open a tab as usual.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (busy) return event.preventDefault()
    setError(undefined)
    setBusy(provider)
    if (!stays || typeof BroadcastChannel === "undefined") return onLeave?.()
    const [w, h] = [500, 680]
    const place = `left=${Math.max(0, window.screenX + (window.outerWidth - w) / 2)},top=${Math.max(0, window.screenY + (window.outerHeight - h) / 2)}`
    if (window.open(oauthHref(provider, next, { popup: true }), "kalyan-sign-in", `popup,width=${w},height=${h},${place}`)) event.preventDefault()
    else onLeave?.()
  }

  if (!providers.length) return error ? <div className="mb-5"><FormMessage ok={false}>{error}</FormMessage></div> : null
  return (
    <div className={cn("space-y-3", !bare && "mb-5")}>
      <FormMessage ok={false}>{error}</FormMessage>
      {providers.map((provider) => {
        return (
          <a
            key={provider}
            href={oauthHref(provider, next, { from })}
            rel="nofollow"
            onClick={(e) => start(e, provider)}
            aria-busy={busy === provider}
            aria-disabled={!!busy}
            className={cn(
              "group flex min-h-11 w-full items-center justify-center gap-3 rounded-xl border border-stone-300 bg-white px-4 py-2 text-center text-sm font-medium text-stone-900 shadow-[0_1px_2px_rgba(68,50,10,0.08)] outline-none",
              "transition-[border-color,box-shadow,transform] duration-200 hover:border-stone-400 hover:shadow-[0_6px_18px_-8px_rgba(68,50,10,0.35)] active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 motion-reduce:transition-none",
              busy && "cursor-default",
              busy && busy !== provider && "opacity-60",
            )}
          >
            {busy === provider ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-stone-600" aria-hidden /> : <ProviderMark provider={provider} />}
            <span aria-live="polite">{busy === provider ? tr("Opening {name}…", { name: OAUTH_NAMES[provider] }) : tr("Continue with {name}", { name: OAUTH_NAMES[provider] })}</span>
          </a>
        )
      })}
      {!bare && (
        <>
          <p className="text-center text-xs text-stone-600">
            <Tx
              k="By continuing you accept the {terms} and {privacy}. New accounts show their name on a public profile, which you can change later."
              v={{ terms: <Link href="/terms" target="_blank" className="font-medium text-amber-800 hover:underline">{tr("Terms")}</Link>, privacy: <Link href="/privacy" target="_blank" className="font-medium text-amber-800 hover:underline">{tr("Privacy Policy")}</Link> }}
            />
          </p>
          <div className="flex items-center gap-3 pt-1 text-xs text-stone-600">
            <span className="h-px flex-1 bg-stone-300/70" aria-hidden />
            {tr("or with your email")}
            <span className="h-px flex-1 bg-stone-300/70" aria-hidden />
          </div>
        </>
      )}
    </div>
  )
}

export const ProviderMark = ({ provider }: { provider: OAuthProvider }) => (provider === "google" ? <GoogleIcon /> : <FacebookIcon />)

/** Both marks in their owners' own colours, as their brand rules ask. */
function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}
function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden>
      <path fill="#0866FF" d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.413c0-3.026 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971H15.83c-1.491 0-1.956.93-1.956 1.886v2.264h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" />
    </svg>
  )
}
