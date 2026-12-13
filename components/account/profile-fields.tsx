"use client"

import { useId, type ReactNode } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import { PlaceSearch } from "@/components/astro/place-search"
import { Field } from "@/components/auth/form-parts"
import { Label } from "@/components/ui/label"
import { EXPERIENCE_LEVELS, INTERESTS, type AccountChart, type Experience, type Interest } from "@/lib/account/details"
import type { FieldErrors } from "@/lib/auth/schemas"
import type { BirthInput, BirthPlace } from "@/lib/astro/types"
import { cn } from "@/lib/utils"

/** Fields shared by onboarding and the profile page, so both ask and validate the same way. */
const CHIP = "cursor-pointer select-none rounded-full border px-4 py-2 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500 has-[:focus-visible]:ring-offset-2"
const chip = (on: boolean) => cn(CHIP, on ? "border-amber-500 bg-amber-100 text-amber-950" : "border-stone-300 bg-white text-stone-700 hover:border-amber-400")

export function Choice<K extends string>({ legend, name, options, value, onChange, className }: { legend: ReactNode; name: string; options: Record<K, string>; value: K | null; onChange: (v: K) => void; className?: string }) {
  return (
    <fieldset className={className}>
      <legend className="mb-2 text-sm font-medium text-stone-900">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(options) as K[]).map((k) => (
          <label key={k} className={chip(value === k)}>
            <input type="radio" name={name} value={k} checked={value === k} onChange={() => onChange(k)} className="sr-only" />
            {options[k]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export const ExperienceField = ({ value, onChange }: { value: Experience | null; onChange: (v: Experience) => void }) => (
  <Choice legend="How well do you know astrology?" name="experience" options={EXPERIENCE_LEVELS} value={value} onChange={onChange} />
)

export function InterestsField({ value, onChange }: { value: Interest[]; onChange: (v: Interest[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-stone-900">What are you curious about?</legend>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(INTERESTS) as Interest[]).map((k) => {
          const on = value.includes(k)
          return (
            <label key={k} className={cn(chip(on), "inline-flex items-center gap-1.5")}>
              <input type="checkbox" name="interests" value={k} checked={on} onChange={() => onChange(on ? value.filter((v) => v !== k) : [...value, k])} className="sr-only" />
              {on && <Check className="h-3.5 w-3.5" aria-hidden />}
              {INTERESTS[k]}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

// ---------------------------------------------------------------- birth details
export type BirthDraft = { date: string; time: string; place: BirthPlace | null; gender: BirthInput["gender"]; utcOffsetMinutes?: number }

export const birthDraftFrom = (chart: AccountChart | undefined): BirthDraft =>
  chart
    ? { date: chart.input.date, time: chart.input.time, place: chart.input.place, gender: chart.input.gender, utcOffsetMinutes: chart.input.utcOffsetMinutes }
    : { date: "", time: "", place: null, gender: "other" }

type BirthProps = { value: BirthDraft; onChange: (patch: Partial<BirthDraft>) => void; errors?: FieldErrors }

/** Checked before sending, so a missing answer is pointed out at once. */
export function whenErrors(v: BirthDraft): FieldErrors {
  const today = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  return {
    ...(!v.date ? { date: "Enter your date of birth." } : v.date > today ? { date: "Your birth date can't be in the future." } : v.date < "1900-01-01" ? { date: "Enter a year from 1900 onwards." } : {}),
    ...(!v.time && { time: "Enter your time of birth." }),
  }
}
export const whereErrors = (v: BirthDraft): FieldErrors => ({
  ...(!v.place && { place: "Choose your birth place from the list." }),
})

/** Shown wherever birth details are saved to the account. */
export function TermsNote({ className }: { className?: string }) {
  const link = "font-medium text-stone-900 underline underline-offset-2"
  return (
    <p className={cn("text-xs text-stone-600", className)}>
      By saving, you agree to our{" "}
      <Link href="/terms" target="_blank" className={link}>
        Terms
      </Link>{" "}
      and{" "}
      <Link href="/privacy" target="_blank" className={link}>
        Privacy Policy
      </Link>
      .
    </p>
  )
}

export function WhenFields({ value, onChange, errors }: BirthProps) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Date of birth" name="date" type="date" min="1900-01-01" autoComplete="bday" className="h-12 text-base" value={value.date} onChange={(e) => onChange({ date: e.target.value })} error={errors?.date} />
      <Field label="Time of birth" name="time" type="time" className="h-12 text-base" value={value.time.slice(0, 5)} onChange={(e) => onChange({ time: e.target.value })} error={errors?.time} hint="As exact as you can. It's often on a birth certificate." />
    </div>
  )
}

const GENDERS = { female: "Female", male: "Male", other: "Prefer not to say" } as const

export function WhereFields({ value, onChange, errors }: BirthProps) {
  const id = useId()
  return (
    <div className="space-y-5">
      <div className="space-y-1.5 [&_input]:h-12 [&_input]:bg-white [&_input]:text-base">
        <Label htmlFor={`${id}-place`}>Place of birth</Label>
        <PlaceSearch id={`${id}-place`} invalid={!!errors?.place} noMatch="No match. Try a nearby larger town." value={value.place} onChange={(place) => onChange({ place, utcOffsetMinutes: undefined })} placeholder="Start typing your town or city" />
        {errors?.place ? <p role="alert" className="text-xs text-red-600">{errors.place}</p> : <p className="text-xs text-stone-600">Can&apos;t find it? The nearest larger town works.</p>}
      </div>
      <Choice legend={<>Gender <span className="font-normal text-stone-600">(not used to calculate your chart)</span></>} name="gender" options={GENDERS} value={value.gender} onChange={(gender) => onChange({ gender })} />
      <TermsNote />
    </div>
  )
}
