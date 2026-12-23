"use client"

import { useId, useState, type ReactNode } from "react"
import Link from "next/link"
import { useFormStatus } from "react-dom"
import { Eye, EyeOff, Loader2, CheckCircle2, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input, type InputProps } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n"

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const tr = useTr()
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <div className="rounded-3xl border border-yellow-100 bg-gradient-to-b from-yellow-50 to-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <Link href="/" className="font-serif text-sm font-semibold tracking-wide text-amber-700">
            {tr("Kalyan")}
          </Link>
          <h1 className="mt-2 font-serif text-2xl font-semibold text-gray-900">{tr(title)}</h1>
          {subtitle && <p className="mt-2 text-sm text-gray-600">{tr(subtitle)}</p>}
        </div>
        {children}
      </div>
      {footer && <div className="mt-6 text-center text-sm text-gray-600">{footer}</div>}
    </div>
  )
}

type FieldProps = InputProps & { label: string; name: string; error?: string; hint?: ReactNode }

export function Field({ label, name, error, hint, className, ...props }: FieldProps) {
  const tr = useTr()
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{tr(label)}</Label>
      <Input id={id} name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={cn("h-10 bg-white", className)} {...props} />
      {error ? (
        <p id={`${id}-error`} className="text-xs text-red-600">
          {tr(error)}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-gray-500">
          {tr(hint)}
        </p>
      ) : null}
    </div>
  )
}

export function PasswordField(props: Omit<FieldProps, "type">) {
  const tr = useTr()
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Field {...props} type={visible ? "text" : "password"} className="pr-10" />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2 top-[26px] rounded p-1.5 text-gray-500 hover:text-gray-800"
        aria-label={visible ? tr("Hide password") : tr("Show password")}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  )
}

export function SubmitButton({ children, pendingLabel, disabled }: { children: ReactNode; pendingLabel: string; disabled?: boolean }) {
  const tr = useTr()
  const { pending } = useFormStatus()
  return (
    <Button type="submit" disabled={pending || disabled} aria-disabled={pending || disabled} className="h-10 w-full bg-amber-600 text-white hover:bg-amber-700">
      {pending ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {tr(pendingLabel)}
        </>
      ) : (
        children
      )}
    </Button>
  )
}

export function FormMessage({ ok, children }: { ok: boolean; children?: ReactNode }) {
  const tr = useTr()
  if (!children) return null
  const Icon = ok ? CheckCircle2 : AlertCircle
  return (
    <div
      role={ok ? "status" : "alert"}
      className={cn(
        "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm",
        ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-700",
      )}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{tr(children)}</span>
    </div>
  )
}
