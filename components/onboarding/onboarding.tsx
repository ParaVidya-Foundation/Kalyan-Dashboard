"use client"

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, ArrowRight, Compass, GraduationCap, Loader2, ScrollText, Sparkles } from "lucide-react"
import { type BirthDraft, ExperienceField, InterestsField, WhenFields, HomeField, WhereFields, birthDraftFrom, whenErrors, whereErrors } from "@/components/account/profile-fields"
import { useFocusFirstError } from "@/components/account/parts"
import { useAuth } from "@/components/auth/auth-provider"
import { Field, FormMessage } from "@/components/auth/form-parts"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import { Button } from "@/components/ui/button"
import { updateAccountAction, type AccountResult } from "@/lib/account/actions"
import { change, showcaseBirth } from "@/lib/connect/actions"
import { BIRTH_AUDIENCES, BIRTH_PARTS, BODIES, PROFILE_AUDIENCES, type BirthAudience, type BirthInput, type BirthPart, type Kind, type ProfileAudience } from "@/lib/connect/types"
import { PERSONAS, type Persona, type ProfileDetails } from "@/lib/account/details"
import { finishOnboardingAction, saveDetailsAction, saveOwnBirthAction } from "@/lib/account/profile-actions"
import { saveHomePlace } from "@/lib/notices/actions"
import type { BirthChart, BirthPlace } from "@/lib/astro/types"
import type { Account } from "@/lib/server/account"
import { useKundliStore, useStoreHydrated } from "@/lib/store"
import { cn } from "@/lib/utils"
import { useUsername, UsernameStatus } from "@/components/auth/username-field"
import { joinName, splitName } from "@/lib/names"
import { SITE_URL } from "@/lib/site"
import { isPlaceholder } from "@/lib/usernames"
import { ZodiacWheel } from "./zodiac-wheel"
import { useTr } from "@/lib/i18n"

const STEPS = ["name", "persona", "when", "where", "showcase", "interests"] as const
type Step = (typeof STEPS)[number] | "done"

const COPY: Record<(typeof STEPS)[number], { title: string; why: string }> = {
  name: { title: "Welcome to Kalyan", why: "Let's set up your space. It takes about a minute. First, your real name and your username. Everyone can see them on your public profile, and you can change that in its privacy settings." },
  persona: { title: "What brings you here?", why: "This helps us understand who uses Kalyan. You'll have every tool either way." },
  when: { title: "When were you born?", why: "The date places the planets. The time sets your Lagna, which changes about every two hours." },
  where: { title: "Where were you born?", why: "The place tells us the horizon and local time at your birth. The rest of your chart follows from it." },
  showcase: { title: "Would you like to showcase your astrology details on your profile?", why: "Optional. Your saved charts are never shown on their own. Each detail has its own setting, everything starts private, and you can take it back at any time." },
  interests: { title: "A little about your interests", why: "These go on your private profile. You can change them whenever you like." },
}
/** The step for the place, for somebody who leaves their birth details for later. */
const HOME = { title: "Where do you live?", why: "Sunrise, the Panchang and your notifications follow your place. Only you see it, and you can change it in the settings." }
const PERSONA_ICONS: Record<Persona, typeof Compass> = { student: GraduationCap, enthusiast: Sparkles, professional: ScrollText, other: Compass }

/** Errors shown beside their field; any other goes above the buttons. */
const SHOWN = ["name", "last", "username", "date", "time", "place"]

const offline = (): AccountResult => ({ ok: false, message: "Couldn't reach the server. Check your connection and try again." })

/** Start at the first thing not answered yet, so leaving halfway never means starting over. */
function firstOpenStep(account: Account, details: ProfileDetails, home: BirthPlace | null): Step {
  if (!details.persona) return "name"
  return home || account.charts?.some((c) => c.isSelf) ? "interests" : "when"
}

/** Short first-run setup. Each step saves on its own; everything but the name and a place (of birth, or where they live) can be skipped. */
export function Onboarding({ account, details, home, next }: { account: Account; details: ProfileDetails; home: BirthPlace | null; next: string }) {
  const tr = useTr()
  const router = useRouter()
  const { refresh } = useAuth()
  useStoreHydrated()
  const openChart = useKundliStore((s) => s.openAccountChart)
  const own = account.charts?.find((c) => c.isSelf)

  const [step, setStep] = useState<Step>(() => firstOpenStep(account, details, home))
  const [parts, setParts] = useState(() => splitName(account.name))
  const name = joinName(parts)
  // The username they chose at sign-up, or was made from their name; a placeholder gives way to a suggestion.
  const [ownUsername, setOwnUsername] = useState(isPlaceholder(account.username) ? undefined : (account.username ?? undefined))
  const { username, status, ideas, setUsername } = useUsername(parts, ownUsername)
  const [persona, setPersona] = useState(details.persona)
  const [birth, setBirth] = useState<BirthDraft>(() => birthDraftFrom(own))
  // Without birth details, the place asked for is the one they live in.
  const [living, setLiving] = useState(false)
  const [place, setPlace] = useState(home)
  const [placed, setPlaced] = useState(!!home || !!own)
  const [experience, setExperience] = useState(details.experience)
  const [interests, setInterests] = useState(details.interests)
  const [chart, setChart] = useState<BirthChart | null>(null)
  const [show, setShow] = useState<BirthInput | null>(null)
  const [audience, setAudience] = useState<ProfileAudience | null>(null)
  const [result, setResult] = useState<AccountResult | null>(null)
  const [pending, start] = useTransition()

  // Move focus to the new step's heading, so screen readers announce it and Tab continues from there.
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef(step)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    window.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [step])

  useFocusFirstError(result)

  const go = (to: Step) => {
    setResult(null)
    setStep(to)
  }
  const index = step === "done" ? STEPS.length : STEPS.indexOf(step)

  const finish = async () => {
    const r = await finishOnboardingAction().catch(offline)
    if (!r.ok) return setResult(r)
    await refresh()
    go("done")
  }
  const leave = () =>
    start(async () => {
      const r = await finishOnboardingAction().catch(offline)
      if (!r.ok) return setResult(r)
      await refresh()
      router.replace(next)
    })
  const save = (action: () => Promise<AccountResult>, to: Step) =>
    start(async () => {
      const r = await action().catch(offline)
      if (!r.ok) return setResult(r)
      go(to)
    })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (pending) return
    setResult(null)
    if (step === "name") {
      if (!parts.first.trim() || !parts.last.trim()) return setResult({ ok: false, fieldErrors: { [parts.first.trim() ? "last" : "name"]: parts.first.trim() ? "Enter your last name." : "Enter your first name." } })
      return save(async () => {
        const named = await updateAccountAction({ name })
        const wish = username.trim().toLowerCase()
        // A database without usernames yet, or nothing to change.
        if (!named.ok || !account.username || wish === ownUsername) return named
        if (!wish) return { ok: false, fieldErrors: { username: "Choose a username." } }
        const r = await change("username", { p_slug: wish })
        if (!r.ok) return { ok: false, fieldErrors: { username: r.message } }
        setOwnUsername(wish)
        setUsername(null)
        return named
      }, "persona")
    }
    if (step === "persona") return persona ? save(() => saveDetailsAction({ persona }), "when") : go("when")
    if (step === "when") {
      const fieldErrors = whenErrors(birth)
      return Object.keys(fieldErrors).length ? setResult({ ok: false, fieldErrors }) : (setLiving(false), go("where"))
    }
    if (step === "where" && living) {
      if (!place) return setResult({ ok: false, fieldErrors: { place: "Choose your town or city from the list." } })
      return save(async () => {
        const r = await saveHomePlace(place)
        if (!r.ok) return { ok: false, message: r.message }
        setPlaced(true)
        return { ok: true }
      }, "interests")
    }
    if (step === "where") {
      const fieldErrors = whereErrors(birth)
      if (Object.keys(fieldErrors).length || !birth.place) return setResult({ ok: false, fieldErrors })
      const { date, time, place, gender, utcOffsetMinutes } = birth
      const { ayanamsa, nodeType, dashaYear } = account.preferences
      return start(async () => {
        const r = await saveOwnBirthAction({ input: { name: name.trim() || "Me", gender, date, time, place, utcOffsetMinutes }, options: { ayanamsa, nodeType, dashaYear } }).catch(offline)
        if (!r.ok || !("chart" in r) || !r.chart) {
          if (r.fieldErrors?.date || r.fieldErrors?.time) setStep("when")
          return setResult(r)
        }
        openChart(r.chart, account.id)
        setChart(r.chart)
        setPlaced(true)
        go("showcase")
      })
    }
    if (step === "showcase") {
      if (!show || !(Object.keys(BIRTH_PARTS) as BirthPart[]).some((k) => show[k] !== "private")) return go("interests")
      const kind: Kind = persona === "professional" ? "astrologer" : "student"
      return save(async () => {
        const r = await showcaseBirth(name.trim(), kind, audience, show)
        return r.ok ? { ok: true } : { ok: false, message: r.message }
      }, "interests")
    }
    start(async () => {
      const r = await saveDetailsAction({ experience, interests }).catch(offline)
      if (!r.ok) return setResult(r)
      await finish()
    })
  }

  const skip = step === "persona" ? () => go("when") : step === "when" ? () => (setLiving(true), go("where")) : step === "showcase" ? () => go("interests") : step === "interests" ? () => start(finish) : null
  const moon = chart?.planets.find((p) => p.id === "Moon")
  const errors = result?.fieldErrors

  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-[#fffbf2] font-inter text-stone-900 lg:grid-rows-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      {/* Night sky: the wheel is the progress indicator. Decorative for assistive tech. */}
      <div className="relative h-44 overflow-hidden bg-[radial-gradient(120%_90%_at_50%_0%,#3b3767_0%,#1b1a38_60%,#12112a_100%)] sm:h-56 lg:sticky lg:top-0 lg:h-dvh">
        <div className="absolute left-5 top-5 font-playfair text-xl text-[#fff3cf] lg:left-9 lg:top-8">{tr("Kalyan")}</div>
        <ZodiacWheel
          progress={index / STEPS.length}
          marked={step === "done" && chart && moon ? [chart.ascendant.sign, moon.sign] : undefined}
          className="absolute left-1/2 top-6 w-[26rem] max-w-none -translate-x-1/2 sm:w-[34rem] lg:top-1/2 lg:w-[min(86%,32rem)] lg:-translate-y-1/2"
        />
      </div>

      <div className="flex flex-col px-5 pb-10 pt-6 sm:px-10 lg:px-16 lg:pt-9">
        <div className="flex min-h-10 items-center justify-between gap-4 text-sm">
          {step === "done" ? (
            <span />
          ) : (
            <>
              <div className="flex items-center gap-3">
                {index > 0 && (
                  <button type="button" onClick={() => go(STEPS[index - 1])} disabled={pending} aria-label={tr("Back")} className="-ml-2 rounded-full p-2 text-stone-600 hover:bg-stone-200/60 hover:text-stone-900">
                    <ArrowLeft className="h-5 w-5" aria-hidden />
                  </button>
                )}
                <p className="tabular-nums text-stone-600">
                  {tr("Step {value} of {count}", { value: index + 1, count: STEPS.length })}
                </p>
              </div>
              {placed && (step !== "name" || splitName(account.name).last) && (
                <button type="button" onClick={leave} disabled={pending} className="rounded-full px-3 py-2 text-stone-600 underline-offset-4 hover:text-stone-900 hover:underline">
                  {tr("Finish later")}
                </button>
              )}
            </>
          )}
        </div>

        <div key={step} className="mx-auto flex w-full max-w-xl flex-1 flex-col py-8 lg:justify-center motion-safe:animate-[fade-in-up_.45s_ease-out_both]">
          {step === "done" ? (
            <Done headingRef={heading} name={name.trim()} chart={chart} hasBirth={!!chart || !!own} next={next} />
          ) : (
            <form onSubmit={submit} noValidate>
              <h1 ref={heading} tabIndex={-1} className="text-balance font-playfair text-4xl leading-tight text-stone-900 outline-none sm:text-5xl">
                {tr((step === "where" && living ? HOME : COPY[step]).title)}
              </h1>
              <p className="mt-4 max-w-prose text-base leading-relaxed text-stone-600">{tr((step === "where" && living ? HOME : COPY[step]).why)}</p>

              <div className="mt-8 space-y-7">
                {step === "name" && (
                  <div className="space-y-5">
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label="First name" name="firstName" autoComplete="given-name" maxLength={40} autoFocus className="h-12 text-base" value={parts.first} onChange={(e) => setParts({ ...parts, first: e.target.value })} error={errors?.name} />
                      <Field label="Last name" name="lastName" autoComplete="family-name" maxLength={40} className="h-12 text-base" value={parts.last} onChange={(e) => setParts({ ...parts, last: e.target.value })} error={errors?.last} />
                    </div>
                    <Field label="Middle name (optional)" name="middleName" autoComplete="additional-name" maxLength={40} className="h-12 text-base" value={parts.middle} onChange={(e) => setParts({ ...parts, middle: e.target.value })} />
                    <Field label="Email" name="email" type="email" value={account.email ?? ""} readOnly className="h-12 bg-stone-100 text-base text-stone-600" hint={tr("The address you sign in with. Only you see it.")} />
                    {account.username && (
                      <div className="space-y-1.5">
                        <Field label="Username" name="username" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={30} className="h-12 text-base" value={username} onChange={(e) => (setUsername(e.target.value.toLowerCase()), setResult(null))} error={errors?.username}
                          hint={tr("Your profile address: {name}", { name: `${new URL(SITE_URL).host}/${username}` })} />
                        <UsernameStatus status={errors?.username ? "idle" : status} ideas={ideas} onPick={(u) => (setUsername(u), setResult(null))} />
                      </div>
                    )}
                  </div>
                )}
                {step === "persona" && <PersonaCards value={persona} onChange={setPersona} />}
                {step === "when" && <WhenFields value={birth} onChange={(p) => setBirth((b) => ({ ...b, ...p }))} errors={errors} />}
                {step === "where" && living && <HomeField value={place} onChange={setPlace} error={errors?.place} />}
                {step === "where" && !living && <WhereFields value={birth} onChange={(p) => setBirth((b) => ({ ...b, ...p }))} errors={errors} />}
                {step === "showcase" && <Showcase value={show} onChange={setShow} audience={audience} onAudience={setAudience} />}
                {step === "interests" && (
                  <>
                    <ExperienceField value={experience} onChange={setExperience} />
                    <InterestsField value={interests} onChange={setInterests} />
                  </>
                )}
              </div>

              {result && !result.ok && !SHOWN.some((k) => errors?.[k]) && (
                <div className="mt-6">
                  <FormMessage ok={false}>{tr(result.message)}</FormMessage>
                </div>
              )}
              <div className="mt-9 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button type="submit" disabled={pending} className="h-12 rounded-full bg-yellow-500 px-8 text-base text-gray-900 hover:bg-yellow-400 max-sm:w-full">
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  {step === "where" && !living ? (pending ? tr("Calculating…") : tr("Create my chart")) : step === "interests" ? tr("Finish") : step === "showcase" && !show ? tr("No, keep them private") : tr("Continue")}
                  {!pending && <ArrowRight className="h-4 w-4" aria-hidden />}
                </Button>
                {skip && (
                  <button type="button" onClick={skip} disabled={pending} className="rounded-full px-3 py-2 text-sm text-stone-600 underline-offset-4 hover:text-stone-900 hover:underline max-sm:w-full">
                    {step === "when" ? tr("I don't have this now, skip") : tr("Skip for now")}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}

const PRIVATE: BirthInput = { date: "private", time: "private", place: "private", chart: "private", placements: "private", show: [] }
/** Showing birth details: off unless chosen, then one setting for each detail, all private to begin with. */
function Showcase({ value, onChange, audience, onAudience }: { value: BirthInput | null; onChange: (v: BirthInput | null) => void; audience: ProfileAudience | null; onAudience: (a: ProfileAudience) => void }) {
  const tr = useTr()
  const field = "h-11 w-full rounded-xl border border-stone-300 bg-white px-3 text-base text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
  return (
    <div className="space-y-5">
      <fieldset className="flex flex-wrap gap-3">
        <legend className="sr-only">{tr("Would you like to showcase your astrology details on your profile?")}</legend>
        {([[false, "No, keep them private"], [true, "Yes, let me choose"]] as const).map(([on, label]) => (
          <label key={label} className={cn("flex min-h-11 cursor-pointer items-center rounded-full border px-5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500", !!value === on ? "border-amber-500 bg-amber-100" : "border-stone-300 bg-white")}>
            <input type="radio" name="showcase" className="sr-only" checked={!!value === on} onChange={() => onChange(on ? PRIVATE : null)} />
            {tr(label)}
          </label>
        ))}
      </fieldset>
      {value && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {(Object.keys(BIRTH_PARTS) as BirthPart[]).map((k) => (
              <label key={k} className="block space-y-1.5 text-sm font-medium text-stone-800">
                <span>{tr(BIRTH_PARTS[k])}</span>
                <select className={field} value={value[k]} onChange={(e) => onChange({ ...value, [k]: e.target.value as BirthAudience })}>
                  {(Object.keys(BIRTH_AUDIENCES) as BirthAudience[]).map((a) => <option key={a} value={a}>{tr(BIRTH_AUDIENCES[a])}</option>)}
                </select>
              </label>
            ))}
          </div>
          {value.placements !== "private" && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-stone-800">{tr("Placements to show")}</legend>
              <div className="flex flex-wrap gap-2">
                {BODIES.map((b) => (
                  <label key={b} className={cn("flex min-h-10 cursor-pointer items-center rounded-full border px-4 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500", value.show.includes(b) ? "border-amber-500 bg-amber-100" : "border-stone-300 bg-white")}>
                    <input type="checkbox" className="sr-only" checked={value.show.includes(b)} onChange={(e) => onChange({ ...value, show: e.target.checked ? [...value.show, b] : value.show.filter((x) => x !== b) })} />
                    {tr(b)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <label className="block space-y-1.5 text-sm font-medium text-stone-800">
            <span>{tr("Who can see your profile")}</span>
            <select className={field} value={audience ?? "public"} onChange={(e) => onAudience(e.target.value as ProfileAudience)}>
              {(Object.keys(PROFILE_AUDIENCES) as ProfileAudience[]).map((a) => <option key={a} value={a}>{tr(PROFILE_AUDIENCES[a])}</option>)}
            </select>
          </label>
          <p className="text-sm text-stone-600">{tr("This starts your professional profile, with your name and photo. Everyone can see it unless you choose otherwise here. A detail is shown only to people who may also see the profile.")}</p>
        </>
      )}
    </div>
  )
}

function PersonaCards({ value, onChange }: { value: Persona | null; onChange: (p: Persona) => void }) {
  const tr = useTr()
  return (
    <fieldset>
      <legend className="sr-only">{tr("What brings you here?")}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(PERSONAS) as Persona[]).map((k) => {
          const Icon = PERSONA_ICONS[k]
          return (
            <label
              key={k}
              className={cn(
                "flex cursor-pointer items-center gap-4 rounded-2xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500 has-[:focus-visible]:ring-offset-2",
                value === k ? "border-amber-500 bg-amber-100" : "border-stone-300 bg-white hover:border-amber-400",
              )}
            >
              <input type="radio" name="persona" value={k} checked={value === k} onChange={() => onChange(k)} className="sr-only" />
              <Icon className={cn("h-5 w-5 shrink-0", value === k ? "text-amber-800" : "text-stone-500")} aria-hidden />
              <span className="font-medium">{tr(PERSONAS[k])}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

function Done({ headingRef, name, chart, hasBirth, next }: { headingRef: React.Ref<HTMLHeadingElement>; name: string; chart: BirthChart | null; hasBirth: boolean; next: string }) {
  const tr = useTr()
  const moon = chart?.planets.find((p) => p.id === "Moon")
  const link = (href: string, label: ReactNode, primary = false) => (
    <Button asChild variant={primary ? "default" : "outline"} className={cn("h-12 rounded-full px-8 text-base max-sm:w-full", primary ? "bg-yellow-500 text-gray-900 hover:bg-yellow-400" : "border-stone-300 bg-white")}>
      <Link href={href}>{label}</Link>
    </Button>
  )
  return (
    <div>
      <h1 ref={headingRef} tabIndex={-1} className="text-balance break-words font-playfair text-4xl leading-tight outline-none sm:text-5xl">
        {name ? tr("You're all set, {name}", { name: name.split(/\s+/)[0] }) : tr("You're all set")}
      </h1>
      {chart && moon ? (
        <>
          <p className="mt-4 text-base text-stone-600">{tr("Here is the sky at the moment you were born.")}</p>
          <div className="mt-7 grid items-center gap-7 sm:grid-cols-[minmax(0,15rem)_1fr]">
            <div className="overflow-hidden rounded-2xl border border-amber-200 bg-white p-2">
              <ChartDiagram chart={chart} compact />
            </div>
            <dl className="space-y-4">
              {[
                ["Lagna", chart.ascendant.signName, "The sign rising on the eastern horizon"],
                ["Moon sign", moon.signName, "Your Rashi"],
                ["Nakshatra", tr("{nakshatra}, pada {pada}", { nakshatra: moon.nakshatra, pada: moon.pada }), "The Moon's star"],
              ].map(([term, value, note]) => (
                <div key={term}>
                  <dt className="text-sm text-stone-600">{tr(term)}</dt>
                  <dd className="font-playfair text-2xl text-stone-900">{tr(value)}</dd>
                  <dd className="text-xs text-stone-600">{tr(note)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      ) : (
        <p className="mt-4 max-w-prose text-base leading-relaxed text-stone-600">
          {hasBirth ? tr("Your birth details are saved. Open your chart from your profile whenever you like.") : tr("Add your birth details from your profile when you have them, and your chart will be ready in a moment.")}
        </p>
      )}
      <div className="mt-9 flex flex-wrap gap-3">
        {chart ? link(next, next === "/dashboard" ? "Open my dashboard" : "Continue", true) : link(next === "/dashboard" ? "/" : next, "Start exploring", true)}
        {link("/profile", "See my profile")}
      </div>
    </div>
  )
}
