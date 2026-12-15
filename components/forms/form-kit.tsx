"use client"

import { useId, type ComponentType, type ReactNode } from "react"
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

/** The building blocks of the Kundli and matchmaking forms: one look, one way to show errors. */
export const CONTROL = cn(
  "h-12 w-full min-w-0 appearance-none rounded-xl border border-stone-300/90 bg-white px-3.5 text-left text-base text-stone-900 shadow-[0_1px_2px_rgba(68,50,10,0.04)] outline-none transition-[border-color,box-shadow] duration-150 sm:text-[15px] md:text-[15px]",
  "placeholder:text-stone-500 hover:border-stone-400",
  "focus-visible:border-amber-500 focus-visible:ring-4 focus-visible:ring-amber-400/20",
  "aria-invalid:border-red-500 aria-invalid:ring-0 aria-invalid:focus-visible:ring-4 aria-invalid:focus-visible:ring-red-500/15",
  "disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-500 disabled:opacity-100",
)

/**
 * Date and time inputs keep the browser's own picker (a wheel on phones). Its button is laid over
 * our leading icon, so there is one icon and pressing it opens the picker.
 */
export const PICKER = cn(
  "relative [&::-webkit-date-and-time-value]:text-left",
  "[&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-y-0 [&::-webkit-calendar-picker-indicator]:left-0 [&::-webkit-calendar-picker-indicator]:m-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-10 [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:p-0 [&::-webkit-calendar-picker-indicator]:opacity-0",
)

export type ControlProps = { id: string; "aria-invalid": true | undefined; "aria-describedby": string | undefined; "aria-required": true | undefined }

export function FormField({
  label,
  icon: Icon,
  required,
  error,
  hint,
  action,
  className,
  children,
}: {
  label: string
  icon?: ComponentType<{ className?: string }>
  required?: boolean
  error?: string
  hint?: ReactNode
  /** A small control beside the label. */
  action?: ReactNode
  className?: string
  children: (props: ControlProps) => ReactNode
}) {
  const tr = useTr()
  const id = useId()
  const note = error ?? hint
  return (
    <div className={cn("min-w-0", className)}>
      <div className="mb-1.5 flex min-h-5 items-baseline justify-between gap-2">
        <label htmlFor={id} className="whitespace-nowrap text-sm font-medium text-stone-800">
          {tr(label)}
          {required && (
            <span aria-hidden className="ml-0.5 text-amber-700">
              *
            </span>
          )}
        </label>
        {action}
      </div>
      <div className="relative">
        {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": note ? `${id}-note` : undefined, "aria-required": required || undefined })}
        {Icon && <Icon aria-hidden className="pointer-events-none absolute left-3 top-6 h-[18px] w-[18px] -translate-y-1/2 text-stone-500" />}
      </div>
      {note && (
        <p id={`${id}-note`} role={error ? "alert" : undefined} className={cn("mt-1.5 text-[13px] leading-snug", error ? "text-red-700" : "text-stone-600")}>
          {tr(note)}
        </p>
      )}
    </div>
  )
}

export function Segmented<K extends string>({ legend, name, options, value, onChange }: { legend: string; name: string; options: readonly (readonly [K, string])[]; value: K; onChange: (v: K) => void }) {
  const tr = useTr()
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium text-stone-800">{tr(legend)}</legend>
      <div className="flex h-12 gap-1 rounded-xl bg-stone-200/60 p-1">
        {options.map(([key, label]) => (
          <label
            key={key}
            className={cn(
              "flex flex-1 cursor-pointer select-none items-center justify-center rounded-lg px-2 text-sm transition-[background-color,color,box-shadow] duration-150 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-500",
              value === key ? "bg-white font-medium text-stone-900 shadow-[0_1px_3px_rgba(68,50,10,0.16)]" : "text-stone-600 hover:text-stone-900",
            )}
          >
            <input type="radio" name={name} value={key} checked={value === key} onChange={() => onChange(key)} className="sr-only" />
            {tr(label)}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function SelectInput({ options, onChange, ...props }: { options: Record<string, string>; value: string; onChange: (v: string) => void } & ControlProps) {
  const tr = useTr()
  return (
    <select {...props} onChange={(e) => onChange(e.target.value)} className={cn(CONTROL, "cursor-pointer appearance-auto")}>
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {tr(v)}
        </option>
      ))}
    </select>
  )
}

/** Stays focusable while busy, so keyboard and screen-reader users keep their place. */
export function PrimaryButton({ busy, busyLabel, children, className }: { busy: boolean; busyLabel: string; children: ReactNode; className?: string }) {
  const tr = useTr()
  return (
    <button
      type="submit"
      aria-disabled={busy}
      className={cn(
        "group flex h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-yellow-500 px-6 text-base font-semibold text-stone-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_8px_20px_-8px_rgba(202,138,4,0.65)] outline-none transition-[background-color,transform,box-shadow] duration-150 hover:bg-yellow-400 focus-visible:ring-4 focus-visible:ring-amber-500/50 active:translate-y-px aria-disabled:cursor-wait aria-disabled:bg-yellow-400",
        className,
      )}
    >
      {busy ? <Loader2 aria-hidden className="h-5 w-5 animate-spin" /> : null}
      <span aria-live="polite">{busy ? tr(busyLabel) : children}</span>
      {!busy && <ArrowRight aria-hidden className="h-[18px] w-[18px] transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" />}
    </button>
  )
}

export function FormAlert({ children }: { children?: ReactNode }) {
  if (!children) return null
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800">
      <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      {children}
    </p>
  )
}

export const RequiredNote = () => {
  const tr = useTr()
  return (
  <p className="shrink-0 whitespace-nowrap text-[13px] text-stone-600">
    <span aria-hidden className="text-amber-700">
      *
    </span>{" "}
    {tr("Required")}
  </p>
)
}

/** Take the person to the first field that needs attention. Call after the errors have rendered. */
export function focusFirstInvalid(form: HTMLElement | null) {
  setTimeout(() => form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
}
