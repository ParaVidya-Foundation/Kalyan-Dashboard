"use client"

import { memo, useId, useState } from "react"
import { Calendar, Clock, User } from "lucide-react"
import { PlaceSearch } from "@/components/astro/place-search"
import { DateInput } from "@/components/forms/date-input"
import { CONTROL, FormField, PICKER, Segmented } from "@/components/forms/form-kit"
import { MAX_DATE, MIN_DATE, formatCoordinates, isFutureDate, type BirthFormErrors, type BirthFormValue } from "@/lib/birth-form"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

type Gender = BirthFormValue["gender"]
export const GENDERS = [["male", "Male"], ["female", "Female"], ["other", "Other"]] as const satisfies readonly (readonly [Gender, string])[]

/**
 * Name, date, time, place and gender for one person. Memoised: pass a stable `onChange` so that
 * typing in one person's details doesn't re-render the other's.
 */
export const BirthFields = memo(function BirthFields({
  value,
  errors,
  onChange,
  genders = GENDERS,
  noMatch,
}: {
  value: BirthFormValue
  errors: BirthFormErrors
  onChange: (patch: Partial<BirthFormValue>) => void
  genders?: readonly (readonly [Gender, string])[]
  noMatch?: string
}) {
  const tr = useTr()
  const id = useId()
  const [seconds, setSeconds] = useState(value.time.length > 5)
  const toggleSeconds = () => {
    if (seconds && value.time.length > 5) onChange({ time: value.time.slice(0, 5) })
    setSeconds(!seconds)
  }

  return (
    <div className="@container space-y-5">
      <FormField label="Full name" icon={User} required error={errors.name}>
        {(p) => <input {...p} type="text" autoComplete="off" autoCapitalize="words" maxLength={120} placeholder={tr("e.g. Asha Verma")} value={value.name} onChange={(e) => onChange({ name: e.target.value })} className={cn(CONTROL, "pl-10")} />}
      </FormField>

      <div className="grid grid-cols-1 gap-5 @min-[21.5rem]:grid-cols-2 @min-[21.5rem]:gap-3">
        <FormField label="Date of birth" icon={Calendar} required error={errors.date} hint={isFutureDate(value.date) ? "This date is in the future. Is the year right?" : undefined}>
          {(p) => <DateInput {...p} min={MIN_DATE} max={MAX_DATE} value={value.date} onChange={(date) => onChange({ date })} className={cn(CONTROL, "pl-10 pr-2")} />}
        </FormField>
        <FormField
          label="Time of birth"
          icon={Clock}
          required
          error={errors.time}
          action={
            <button type="button" onClick={toggleSeconds} aria-pressed={seconds} className="-my-1 rounded px-1 py-1 text-right text-xs leading-tight text-stone-600 underline-offset-2 outline-none hover:text-stone-900 hover:underline focus-visible:ring-2 focus-visible:ring-amber-500">
              {seconds ? tr("Hide seconds") : tr("Add seconds")}
            </button>
          }
        >
          {(p) => <input {...p} type="time" step={seconds ? 1 : 60} value={value.time} onChange={(e) => onChange({ time: e.target.value })} className={cn(CONTROL, PICKER, "pl-10 pr-2")} />}
        </FormField>
      </div>

      <FormField label="Place of birth" required error={errors.place} hint={value.place ? `${formatCoordinates(value.place)} · ${value.place.timezone}` : "Type a few letters, then choose from the list."}>
        {({ "aria-invalid": invalid, "aria-describedby": describedBy, id: fieldId }) => (
          <PlaceSearch id={fieldId} invalid={!!invalid} describedBy={describedBy} required icon inputClassName={CONTROL} noMatch={noMatch} placeholder="City, town or village" value={value.place} onChange={(place) => onChange({ place })} />
        )}
      </FormField>

      <Segmented legend="Gender" name={`${id}-gender`} options={genders} value={value.gender} onChange={(gender) => onChange({ gender })} />
    </div>
  )
})
