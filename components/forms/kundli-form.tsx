"use client"

import { track } from "@/components/tracking/tracking"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronDown } from "lucide-react"
import { useAuth, usePreferences } from "@/components/auth/auth-provider"
import { SignInDialog } from "@/components/auth/lazy-sign-in-dialog"
import { BirthFields } from "@/components/forms/birth-fields"
import { CONTROL, FormAlert, FormField, PrimaryButton, RequiredNote, SelectInput, focusFirstInvalid } from "@/components/forms/form-kit"
import { AYANAMSA_OPTIONS, NODE_OPTIONS } from "@/lib/account/choices"
import { astroAPI } from "@/lib/api"
import type { AyanamsaId } from "@/lib/astro/ayanamsa"
import { DASHA_YEARS, type DashaYearId } from "@/lib/astro/dasha"
import type { NodeType } from "@/lib/astro/ephemeris"
import type { GenerateRequest } from "@/lib/astro/schema"
import { EMPTY_MANUAL, emptyBirth, parseManualPlace, requestErrorMessage, toBirthInput, validateBirth, type BirthFormErrors, type BirthFormValue, type ManualPlace } from "@/lib/birth-form"
import { RESUME_PATH, dropDraft, isResumeUrl, keepDraft, takeDraft } from "@/lib/kundli-draft"
import { ApiError } from "@/lib/services/http"
import { openAndKeep } from "@/lib/kundli-sync"
import { cn } from "@/lib/utils"
import { Tx, useTr } from "@/lib/i18n"

const TERMS = "font-medium text-stone-800 underline underline-offset-2"
const DASHA_YEAR_OPTIONS = Object.fromEntries(Object.entries(DASHA_YEARS).map(([id, y]) => [id, y.label]))

export function KundliForm({ title = "Generate your Kundli" }: { title?: string }) {
  const tr = useTr()
  const router = useRouter()
  const formRef = useRef<HTMLFormElement>(null)

  const [birth, setBirth] = useState<BirthFormValue>(() => emptyBirth())
  const [manual, setManual] = useState<ManualPlace>(EMPTY_MANUAL)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [errors, setErrors] = useState<BirthFormErrors>({})
  const [manualError, setManualError] = useState<string>()
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)
  // A checked request that is waiting for its owner to sign in.
  const { status, user, refresh } = useAuth()
  const [waiting, setWaiting] = useState<GenerateRequest | null>(null)
  // Read when the Kundli arrives: its owner may have signed in on this page a moment before.
  const owner = useRef<string | null>(null)
  useEffect(() => void (owner.current = user?.id ?? null), [user])

  // Null until the user picks one here; the defaults come from their settings.
  const prefs = usePreferences()
  const [ayanamsaChoice, setAyanamsa] = useState<AyanamsaId | null>(null)
  const [nodeChoice, setNodeType] = useState<NodeType | null>(null)
  const [dashaYearChoice, setDashaYear] = useState<DashaYearId | null>(null)
  const ayanamsa = ayanamsaChoice ?? prefs.ayanamsa
  const nodeType = nodeChoice ?? prefs.nodeType
  const dashaYear = dashaYearChoice ?? prefs.dashaYear

  const change = useCallback((patch: Partial<BirthFormValue>) => {
    setBirth((b) => ({ ...b, ...patch }))
    // An error goes away as soon as its field is edited.
    setErrors((e) => (Object.keys(patch).some((k) => k in e) ? Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))) : e))
    if (patch.place) setManualError(undefined)
  }, [])
  const changeManual = (patch: Partial<ManualPlace>) => {
    setManual((m) => ({ ...m, ...patch }))
    setManualError(undefined)
    setErrors(({ place: _place, ...rest }) => rest)
  }

  const generate = useCallback(
    async ({ options, ...input }: GenerateRequest) => {
      if (sending.current) return
      sending.current = true
      setBusy(true)
      setSubmitError(null)
      try {
        const chart = await astroAPI.generateChart(input, options)
        openAndKeep(chart, owner.current)
        track("generate_kundli")
        dropDraft()
        // Stay busy until the dashboard replaces this page, so a second press can't send again.
        router.push("/dashboard")
      } catch (err) {
        sending.current = false
        setBusy(false)
        if (err instanceof ApiError && err.status === 401) {
          // The session ended since this page last checked.
          void refresh()
          setWaiting({ ...input, options })
        } else setSubmitError(requestErrorMessage(err, "The Kundli couldn't be generated. Please try again."))
      }
    },
    [refresh, router],
  )

  const closeSignIn = useCallback(() => {
    setWaiting(null)
    dropDraft()
  }, [])
  const signedIn = useCallback(() => {
    setWaiting(null)
    if (waiting) void generate(waiting)
  }, [generate, waiting])

  // Back from the confirmation email: put the details back and carry on.
  useEffect(() => {
    if (status === "loading" || !isResumeUrl(window.location.search)) return
    window.history.replaceState(null, "", window.location.pathname)
    void takeDraft().then((draft) => {
      if (!draft) return
      setBirth({ name: draft.name, date: draft.date, time: draft.time, gender: draft.gender, place: draft.place })
      if (draft.options?.ayanamsa) setAyanamsa(draft.options.ayanamsa)
      if (draft.options?.nodeType) setNodeType(draft.options.nodeType)
      if (draft.options?.dashaYear) setDashaYear(draft.options.dashaYear)
      if (status === "signed-in") void generate(draft)
      else setWaiting(draft)
    })
  }, [status, generate])

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (sending.current) return
    const typed = birth.place ? null : parseManualPlace(manual)
    const place = birth.place ?? (typed && "place" in typed ? typed.place : null)
    const badCoordinates = typed && "error" in typed ? typed.error : undefined
    const next = validateBirth({ ...birth, place })
    if (badCoordinates) delete next.place
    setErrors(next)
    setManualError(badCoordinates)
    setSubmitError(null)
    if (badCoordinates) setShowAdvanced(true)
    if (Object.keys(next).length || badCoordinates || !place) {
      focusFirstInvalid(formRef.current)
      return
    }

    const request: GenerateRequest = { ...toBirthInput(birth, place), options: { ayanamsa, nodeType, dashaYear } }
    if (status === "guest") setWaiting(request)
    else void generate(request)
  }

  return (
    <section aria-labelledby="kundli-form-title" className="w-full rounded-3xl border border-white bg-white/90 p-5 shadow-[0_1px_2px_rgba(68,50,10,0.05),0_24px_60px_-24px_rgba(120,80,10,0.28)] sm:p-8">
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <h2 id="kundli-form-title" className="font-playfair text-[22px] leading-tight text-stone-900 sm:text-2xl">
          {tr(title)}
        </h2>
        <RequiredNote />
      </div>

      <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={busy}>
        <BirthFields value={birth} errors={errors} onChange={change} />

        <div className="mt-5 border-t border-stone-200">
          <button
            type="button"
            onClick={() => setShowAdvanced((s) => !s)}
            aria-expanded={showAdvanced}
            aria-controls="kundli-advanced"
            className="flex min-h-12 w-full items-center gap-2 rounded-lg py-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <span className="font-medium text-stone-800">{tr("Advanced")}</span>
            <span className="min-w-0 flex-1 truncate text-right text-[13px] text-stone-600">
              {tr(AYANAMSA_OPTIONS[ayanamsa])}, {tr(NODE_OPTIONS[nodeType].toLowerCase())}
            </span>
            <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-stone-500 transition-transform duration-200 motion-reduce:transition-none", showAdvanced && "rotate-180")} />
          </button>
          <div id="kundli-advanced" inert={!showAdvanced} className={cn("grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none", showAdvanced ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0")}>
            {/* The negative margin leaves room for focus rings, which overflow-hidden would cut off. */}
            <div className="-mx-1 overflow-hidden px-1">
              <div className="grid gap-4 pb-5 pt-1 min-[420px]:grid-cols-2 min-[420px]:gap-x-3">
                <FormField label="Ayanamsa">{(p) => <SelectInput {...p} options={AYANAMSA_OPTIONS} value={ayanamsa} onChange={(v) => setAyanamsa(v as AyanamsaId)} />}</FormField>
                <FormField label="Rahu/Ketu">{(p) => <SelectInput {...p} options={NODE_OPTIONS} value={nodeType} onChange={(v) => setNodeType(v as NodeType)} />}</FormField>
                <FormField label="Dasha year" className="min-[420px]:col-span-2">
                  {(p) => <SelectInput {...p} options={DASHA_YEAR_OPTIONS} value={dashaYear} onChange={(v) => setDashaYear(v as DashaYearId)} />}
                </FormField>
                <fieldset disabled={!!birth.place} className="min-w-0 min-[420px]:col-span-2">
                  <legend className="mb-1 text-sm font-medium text-stone-800">{tr("Place not listed?")}</legend>
                  <p className="mb-3 text-[13px] text-stone-600">
                    {birth.place ? tr("Not needed: you've chosen a place. Clear it to enter coordinates.") : tr("Enter its coordinates instead. Use minus for south and west.")}
                  </p>
                  <div className="grid gap-3 min-[420px]:grid-cols-3">
                    {(
                      [
                        ["lat", "Latitude", "28.0444"],
                        ["lon", "Longitude", "76.1083"],
                        ["tz", "Time zone", "Asia/Kolkata"],
                      ] as const
                    ).map(([key, label, example]) => (
                      <FormField key={key} label={label}>
                        {(p) => (
                          <input
                            {...p}
                            aria-invalid={manualError ? true : undefined}
                            aria-describedby={manualError ? "kundli-manual-error" : undefined}
                            // "decimal" keypads on phones have no minus sign.
                            inputMode="text"
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            placeholder={tr(example)}
                            value={manual[key]}
                            onChange={(e) => changeManual({ [key]: e.target.value })}
                            className={CONTROL}
                          />
                        )}
                      </FormField>
                    ))}
                  </div>
                  {manualError && (
                    <p id="kundli-manual-error" role="alert" className="mt-1.5 text-[13px] text-red-700">
                      {tr(manualError)}
                    </p>
                  )}
                </fieldset>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 pt-2">
          <FormAlert>{tr(submitError)}</FormAlert>
          <PrimaryButton busy={busy} busyLabel="Calculating your chart…">
            {tr("Generate Kundli")}
          </PrimaryButton>
          <p className="text-center text-xs text-stone-600">
            <Tx k="Saved to your private Kundli Cloud. By generating, you agree to our {terms} and {privacy}." v={{ terms: <Link href="/terms" target="_blank" className={TERMS}>{tr("Terms")}</Link>, privacy: <Link href="/privacy" target="_blank" className={TERMS}>{tr("Privacy Policy")}</Link> }} />
          </p>
        </div>
      </form>
      <SignInDialog open={!!waiting} next={RESUME_PATH} onClose={closeSignIn} onSignedIn={signedIn} onConfirmSent={() => waiting && keepDraft(waiting)} />
    </section>
  )
}
