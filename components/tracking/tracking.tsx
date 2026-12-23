"use client"

import { Suspense, useEffect, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { useTr } from "@/lib/i18n"
import { CONSENT_COOKIE, consentValue, cookie, forget, EVENT_COOKIE, GA_ID, GTM_ID, isPublic, MEASURES, parseConsent, PIXEL_ID, reportable, setCookie, type Consent } from "@/lib/tracking"

type Fbq = ((...args: unknown[]) => void) & { queue: unknown[]; callMethod?: (...a: unknown[]) => void; push?: unknown; loaded?: boolean; version?: string; disablePushState?: boolean }
declare global {
  interface Window { dataLayer?: unknown[]; fbq?: Fbq; _fbq?: Fbq }
}

const heard = new Set<() => void>()
const tell = () => heard.forEach((f) => f())
const listen = (f: () => void) => (heard.add(f), () => void heard.delete(f))
let open = false
/** Opens the cookie choices again, from the footer or the privacy settings. */
export const openCookieChoices = () => ((open = true), tell())

/** Forms that a banner would cover. Nothing is measured without a choice, so the question can wait. */
const QUIET = /^\/(login|signup|forgot-password)(\/|$)/
const ANY = MEASURES.analytics || MEASURES.marketing
const consentNow = () => cookie(CONSENT_COOKIE) ?? ""

/** gtag's own form: Google reads the `arguments` object, not an array. */
function gtag(..._args: unknown[]) {
  // eslint-disable-next-line prefer-rest-params
  ;(window.dataLayer ??= []).push(arguments)
}
function load(src: string) {
  const s = document.createElement("script")
  s.async = true
  s.src = src
  document.head.append(s)
}

const started = { google: false, meta: false }
function startGoogle(c: Consent) {
  const ads = c.marketing ? "granted" : "denied"
  const state = { analytics_storage: "granted", ad_storage: ads, ad_user_data: ads, ad_personalization: ads }
  if (started.google) return gtag("consent", "update", state)
  started.google = true
  gtag("consent", "default", state)
  gtag("js", new Date())
  if (GA_ID) {
    gtag("config", GA_ID, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false })
    load(`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`)
  }
  if (GTM_ID) {
    window.dataLayer!.push({ "gtm.start": Date.now(), event: "gtm.js" })
    load(`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`)
  }
}
function startMeta() {
  if (started.meta) return
  started.meta = true
  const f = ((...args: unknown[]) => (f.callMethod ? f.callMethod(...args) : f.queue.push(args))) as Fbq
  Object.assign(f, { queue: [], push: f, loaded: true, version: "2.0", disablePushState: true })
  window.fbq = window._fbq = f
  // Meta would otherwise read buttons and page details by itself.
  f("set", "autoConfig", false, PIXEL_ID)
  f("init", PIXEL_ID)
  load("https://connect.facebook.net/en_US/fbevents.js")
}

/** One thing somebody did. Only fixed words as details: no names, birth details, results or search words. */
export function track(event: "sign_up" | "generate_kundli" | "match_kundli", details: Record<string, string> = {}) {
  if (!MEASURES.analytics || !started.google || !parseConsent(consentNow())?.analytics) return
  gtag("event", event, details)
}

/** Written by the server when an account was really made (lib/server/signup-event.ts); reported once. */
function reportSignUp(c: Consent) {
  const [method, eventID] = (cookie(EVENT_COOKIE) ?? "").split(".")
  if (!eventID) return
  setCookie(EVENT_COOKIE, "", 0)
  if (c.analytics) track("sign_up", { method })
  // The server reports the same event with the same id; Meta counts the two once.
  if (c.marketing && started.meta) window.fbq?.("track", "CompleteRegistration", {}, { eventID })
}

export function Tracking() {
  return ANY ? <Suspense fallback={null}><Watch /></Suspense> : null
}

function Watch() {
  const raw = useSyncExternalStore(listen, consentNow, () => null)
  const asked = useSyncExternalStore(listen, () => open, () => false)
  const path = usePathname()
  const at = `${path}?${useSearchParams()}`
  const consent = parseConsent(raw)

  useEffect(() => {
    const c = parseConsent(raw)
    const page = reportable(location.href)
    // Nothing is even loaded on a private page.
    if (!c || !page) return
    if (c.analytics && MEASURES.analytics) {
      startGoogle(c)
      const from = document.referrer && new URL(document.referrer).origin !== location.origin ? document.referrer : ""
      const details = { page_location: page.url, page_title: page.url.endsWith("/member-profile") ? "Profile" : document.title, page_referrer: from }
      gtag("set", details)
      gtag("event", "page_view", details)
    }
    // Meta always reads the real address, so pages whose address says more are left out.
    if (c.marketing && MEASURES.marketing && page.plain) {
      startMeta()
      window.fbq?.("track", "PageView")
    }
    reportSignUp(c)
  }, [raw, at])

  const waits = QUIET.test(path) || !isPublic(path)
  if (raw === null || (!asked && (consent || waits))) return null
  return <Choices now={consent} />
}

function Choices({ now }: { now: Consent | null }) {
  const tr = useTr()
  const [detail, setDetail] = useState(!!now)
  const [c, setC] = useState<Consent>(now ?? { analytics: false, marketing: false })
  const save = (next: Consent) => {
    const kept = { analytics: next.analytics && MEASURES.analytics, marketing: next.marketing && MEASURES.marketing }
    setCookie(CONSENT_COOKIE, consentValue(kept), 180 * 86_400)
    open = false
    const withdrawn = (started.google && !kept.analytics) || (started.meta && !kept.marketing)
    if (withdrawn) {
      forget()
      // A script that runs already can only be stopped by loading the page without it.
      return location.reload()
    }
    tell()
  }
  const button = "min-h-11 flex-1 whitespace-nowrap rounded-full border border-stone-900 px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
  return (
    <section aria-label={tr("Cookie choices")} className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-h-[80vh] max-w-xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 text-stone-800 shadow-xl print:hidden">
      <h2 className="font-inter text-base font-semibold text-stone-950">{tr("Cookie choices")}</h2>
      <p className="mt-1 text-sm leading-relaxed">
        {tr("Kalyan works without optional cookies. If you allow them, they show us which pages are used. Birth details are never sent.")}{" "}
        <Link href="/privacy#cookies-tracking" className="font-medium text-amber-800 underline underline-offset-2">{tr("Privacy Policy")}</Link>
      </p>
      {detail && (
        <div className="mt-3 divide-y divide-stone-100 border-y border-stone-100">
          <Choice label="Needed" desc="Keeps you signed in and remembers your settings." checked disabled />
          {MEASURES.analytics && <Choice label="Statistics" desc="Google Analytics counts visits and pages." checked={c.analytics} onChange={(analytics) => setC({ ...c, analytics })} />}
          {MEASURES.marketing && <Choice label="Advertising" desc="Meta measures whether our ads on Facebook and Instagram work." checked={c.marketing} onChange={(marketing) => setC({ ...c, marketing })} />}
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={`${button} hover:bg-stone-100`} onClick={() => save({ analytics: false, marketing: false })}>{tr("Decline")}</button>
        <button type="button" className={`${button} hover:bg-stone-100`} onClick={() => save({ analytics: true, marketing: true })}>{tr("Allow all")}</button>
        {detail ? <button type="button" className={`${button} bg-stone-900 text-white hover:bg-stone-700`} onClick={() => save(c)}>{tr("Save choices")}</button>
          : <button type="button" className="min-h-11 flex-1 rounded-full px-5 text-sm font-semibold underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-amber-600" onClick={() => setDetail(true)}>{tr("Choose")}</button>}
      </div>
    </section>
  )
}

function Choice({ label, desc, checked, disabled, onChange }: { label: string; desc: string; checked: boolean; disabled?: boolean; onChange?: (on: boolean) => void }) {
  const tr = useTr()
  return (
    <label className="flex min-h-11 items-start gap-3 py-3 text-sm">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-amber-700" />
      <span><span className="block font-medium text-stone-950">{tr(label)}</span><span className="text-stone-600">{tr(desc)}</span></span>
    </label>
  )
}

/** Shows nothing while no measuring service is switched on: there is nothing to choose then. */
export function CookieChoicesButton({ className }: { className?: string }) {
  const tr = useTr()
  return ANY ? <button type="button" onClick={openCookieChoices} className={className}>{tr("Cookie choices")}</button> : null
}
