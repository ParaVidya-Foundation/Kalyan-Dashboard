"use client"

import { track } from "@/components/tracking/tracking"
import { useCallback, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Download, Heart } from "lucide-react"
import { BirthFields } from "@/components/forms/birth-fields"
import { FormAlert, PrimaryButton, RequiredNote, focusFirstInvalid } from "@/components/forms/form-kit"
import { KundliPicker, SignBadge } from "@/components/forms/kundli-picker"
import { astroAPI } from "@/lib/api"
import { resolveChartOptions } from "@/lib/astro/options"
import type { BirthInput } from "@/lib/astro/types"
import { emptyBirth, requestErrorMessage, toBirthInput, validateBirth, type BirthFormErrors, type BirthFormValue } from "@/lib/birth-form"
import { useMatchStore } from "@/lib/match-store"
import { importedValue, isUnedited, sharedOptions, type SavedKundli } from "@/lib/saved-kundlis"
import { birthKey } from "@/lib/store"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

const GENDERS = [["male", "Male"], ["female", "Female"]] as const
const NO_MATCH = "No match. Try the nearest larger town."

/** One person's answers. `change` is stable, so typing for one doesn't re-render the other's fields. */
function usePerson(gender: "male" | "female") {
  const [value, setValue] = useState<BirthFormValue>(() => emptyBirth(gender))
  const [errors, setErrors] = useState<BirthFormErrors>({})
  const [imported, setImported] = useState<SavedKundli | null>(null)
  /** Counts imports and clears: the fields start afresh each time. */
  const [filled, setFilled] = useState(0)
  const change = useCallback((patch: Partial<BirthFormValue>) => {
    setValue((v) => ({ ...v, ...patch }))
    setErrors((e) => (Object.keys(patch).some((k) => k in e) ? Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))) : e))
  }, [])
  const check = () => {
    const next = validateBirth(value)
    setErrors(next)
    return Object.keys(next).length === 0
  }
  const fill = (kundli: SavedKundli | null) => {
    setValue((v) => (kundli ? importedValue(kundli, v.gender) : emptyBirth(gender)))
    setImported(kundli)
    setErrors({})
    setFilled((n) => n + 1)
  }
  /** The saved kundli, while its birth details are unchanged. */
  const source = imported && isUnedited(value, imported) ? imported : null
  const toInput = (): BirthInput | null => {
    if (!value.place) return null
    const input = toBirthInput(value, value.place)
    const offset = source?.input.utcOffsetMinutes
    return offset === undefined ? input : { ...input, utcOffsetMinutes: offset }
  }
  return { value, errors, imported, source, filled, change, check, fill, toInput }
}
type PersonState = ReturnType<typeof usePerson>

export function MatchMakingForm() {
  const tr = useTr()
  const router = useRouter()
  const setResult = useMatchStore((s) => s.setResult)
  const formRef = useRef<HTMLFormElement>(null)
  const one = usePerson("male")
  const two = usePerson("female")
  const [picking, setPicking] = useState<1 | 2 | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const sending = useRef(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sending.current) return
    setError(null)
    const [oneOk, twoOk] = [one.check(), two.check()]
    const [a, b] = [one.toInput(), two.toInput()]
    if (!oneOk || !twoOk || !a || !b) {
      focusFirstInvalid(formRef.current)
      return
    }
    if (birthKey(a) === birthKey(b)) return setError("Person 1 and Person 2 have the same details. Choose two different people.")
    // Ashtakoota is directional: the male chart is the "boy" side when genders differ.
    const [boy, girl] = a.gender === "female" && b.gender === "male" ? [b, a] : [a, b]

    sending.current = true
    setBusy(true)
    try {
      setResult(await astroAPI.match(boy, girl, sharedOptions(one.source, two.source)), one.imported?.accountId ?? two.imported?.accountId ?? null)
      track("match_kundli")
      // Stay busy until the report replaces this page, so a second press can't send again.
      router.push("/match-making/MatchMakingReport")
    } catch (err) {
      setError(requestErrorMessage(err, "The match couldn't be calculated. Please try again."))
      sending.current = false
      setBusy(false)
    }
  }

  const target = picking === 1 ? one : two
  const other = picking === 1 ? two : one

  return (
    <>
      <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={busy} className="w-full">
        <div className="relative grid md:grid-cols-2 md:gap-6">
          <Person n={1} tone="from-amber-100 to-amber-200/80 text-amber-900" person={one} onImport={() => setPicking(1)} />
          {/* In the middle of the two cards: between them on phones, over the gap on wider screens. */}
          <span aria-hidden className="relative z-10 mx-auto -my-2 grid h-14 w-14 place-items-center rounded-full border border-white bg-white/75 text-rose-500 shadow-[inset_0_1px_0_#fff,0_12px_30px_-8px_rgba(190,60,60,0.45)] backdrop-blur-xl md:absolute md:left-1/2 md:top-1/2 md:z-30 md:my-0 md:-translate-x-1/2 md:-translate-y-1/2">
            <Heart className="h-6 w-6 fill-current" />
          </span>
          <Person n={2} tone="from-rose-100 to-orange-100 text-rose-900" person={two} onImport={() => setPicking(2)} />
        </div>

        <div className="mx-auto mt-7 w-full max-w-md space-y-4">
          <FormAlert>{tr(error)}</FormAlert>
          <PrimaryButton busy={busy} busyLabel="Matching the charts…">
            {tr("Generate match report")}
          </PrimaryButton>
        </div>
      </form>

      {picking && (
        <KundliPicker
          key={picking}
          person={picking}
          selected={target.source?.key ?? null}
          taken={other.source?.key ?? null}
          onClose={() => setPicking(null)}
          onPick={(kundli) => {
            target.fill(kundli)
            setError(null)
            setPicking(null)
          }}
        />
      )}
    </>
  )
}

function Person({ n, tone, person, onImport }: { n: 1 | 2; tone: string; person: PersonState; onImport: () => void }) {
  const tr = useTr()
  return (
    // Raised while in use, so its list of places opens above the card that follows.
    <fieldset className="relative min-w-0 rounded-[28px] border border-white/80 bg-gradient-to-br from-white/70 via-white/45 to-white/60 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_30px_70px_-32px_rgba(150,80,20,0.4)] backdrop-blur-2xl backdrop-saturate-150 focus-within:z-20 motion-safe:animate-[rise_0.5s_cubic-bezier(0.22,1,0.36,1)] sm:p-7 md:px-6 lg:p-8">
      <legend className="sr-only">{tr("Person {n}", { n })}</legend>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 aria-hidden className="flex items-center gap-3 font-playfair text-2xl text-stone-900">
          <span className={cn("grid h-9 w-9 place-items-center rounded-full border border-white bg-gradient-to-br font-inter text-sm font-semibold", tone)}>{n}</span>
          {tr("Person {n}", { n })}
        </h2>
        <RequiredNote />
      </div>
      <ImportBar n={n} person={person} onImport={onImport} />
      <BirthFields key={person.filled} value={person.value} errors={person.errors} onChange={person.change} genders={GENDERS} noMatch={NO_MATCH} />
    </fieldset>
  )
}

const SMALL = "min-h-9 rounded-lg px-2 text-sm font-medium text-stone-800 outline-none hover:bg-white/80 focus-visible:ring-2 focus-visible:ring-amber-500"

/** The import button, or the kundli the details came from. */
function ImportBar({ n, person: { imported, source, value, fill }, onImport }: { n: 1 | 2; person: PersonState; onImport: () => void }) {
  const tr = useTr()
  if (!imported)
    return (
      <button
        type="button"
        onClick={onImport}
        aria-haspopup="dialog"
        aria-label={tr("Import Kundli for Person {n}", { n })}
        className="mb-6 flex h-[68px] w-full items-center justify-center gap-2.5 rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-100/80 via-yellow-50/80 to-orange-100/70 px-4 text-[15px] font-semibold text-stone-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_10px_24px_-16px_rgba(180,110,10,0.7)] outline-none transition-[border-color,box-shadow,transform] duration-150 hover:border-amber-400 hover:shadow-[inset_0_1px_0_#fff,0_14px_28px_-14px_rgba(180,110,10,0.75)] focus-visible:ring-4 focus-visible:ring-amber-400/40 motion-safe:active:scale-[0.99]"
      >
        <Download aria-hidden className="h-[18px] w-[18px] text-amber-800" />
        {tr("Import Kundli")}
      </button>
    )
  const facts = source?.facts
  const ayanamsa = source ? resolveChartOptions(source.options).ayanamsa : "lahiri"
  return (
    <div className="mb-6 flex min-h-[68px] flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-white/90 bg-white/60 px-3 py-2 shadow-[inset_0_1px_0_#fff]">
      <SignBadge sign={facts?.moonSign} />
      <p className="min-w-0 flex-1 basis-36 text-[13px] leading-snug text-stone-700" aria-live="polite">
        <span className="block truncate text-sm font-medium text-stone-900">{source ? tr("Imported: {name}", { name: imported.input.name }) : tr("Edited after import")}</span>
        {facts ? tr("{moonSign} Moon · {nakshatra} {pada} · {lagna} Lagna", { moonSign: facts.moonSign, nakshatra: facts.nakshatra, pada: facts.pada, lagna: facts.lagna }) : source ? tr("Chart will be calculated in the report.") : tr("The chart will be recalculated from these details.")}
        {ayanamsa !== "lahiri" && tr(" · saved with {value} ayanamsa", { value: { raman: "B.V. Raman", krishnamurti: "KP", fagan_bradley: "Fagan/Bradley" }[ayanamsa] })}
        {imported.input.gender === "other" && tr(" · matched as {gender}", { gender: value.gender })}
      </p>
      <span className="flex gap-0.5">
        <button type="button" onClick={onImport} aria-haspopup="dialog" aria-label={tr("Replace the kundli for Person {n}", { n })} className={SMALL}>
          {tr("Replace")}
        </button>
        <button type="button" onClick={() => fill(null)} aria-label={tr("Clear Person {n}", { n })} className={SMALL}>
          {tr("Clear")}
        </button>
      </span>
    </div>
  )
}
