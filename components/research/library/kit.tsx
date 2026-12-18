"use client"

import { useCallback, useId, useState, type ComponentProps, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { SignInDialog } from "@/components/auth/sign-in-dialog"
import { dateTime, useLocale, useTr } from "@/lib/i18n"
import { change } from "@/lib/research/actions"
import { STATUS, type ChangeInput, type ChangeName, type ChangeResult, type PaperStatus } from "@/lib/research/types"
import { btn, CARD, INPUT, type Tone } from "./styles"
import { cn } from "@/lib/utils"

/** The few shared pieces of the research pages. Titles and labels given as plain text are translated when a translation exists; text written by people goes in as an element. */

export function Btn({ tone, busy, className, children, ...props }: ComponentProps<"button"> & { tone?: Tone; busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} className={btn(tone, className)}>
      {busy && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </button>
  )
}

export function Heading({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const tr = useTr()
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h1 className="font-playfair text-3xl font-semibold tracking-tight text-stone-900 sm:text-4xl">{tr(title)}</h1>
        {children && <div className="mt-2 text-stone-600">{children}</div>}
      </div>
      {action}
    </header>
  )
}

/** A labelled control. `children` gets the id to use. */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: (id: string, hintId?: string) => ReactNode; className?: string }) {
  const tr = useTr()
  const id = useId()
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-sm font-medium text-stone-800">{tr(label)}</label>
      {children(id, hint ? `${id}h` : undefined)}
      {hint && <p id={`${id}h`} className="text-xs text-stone-600">{hint}</p>}
    </div>
  )
}
type Text<T extends "input" | "textarea" | "select"> = Omit<ComponentProps<T>, "onChange"> & { label: string; hint?: ReactNode; onChange?: (value: string) => void }
export function TextField({ label, hint, className, onChange, ...props }: Text<"input">) {
  return <Field label={label} hint={hint} className={className}>{(id, h) => <input id={id} aria-describedby={h} className={INPUT} {...props} onChange={onChange && ((e) => onChange(e.target.value))} />}</Field>
}
export function AreaField({ label, hint, className, rows = 5, onChange, ...props }: Text<"textarea">) {
  return <Field label={label} hint={hint} className={className}>{(id, h) => <textarea id={id} rows={rows} aria-describedby={h} className={cn(INPUT, "leading-relaxed")} {...props} onChange={onChange && ((e) => onChange(e.target.value))} />}</Field>
}
export function SelectField({ label, hint, className, options, onChange, ...props }: Text<"select"> & { options: [string, string][] }) {
  return (
    <Field label={label} hint={hint} className={className}>
      {(id, h) => (
        <select id={id} aria-describedby={h} className={INPUT} {...props} onChange={onChange && ((e) => onChange(e.target.value))}>
          {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>
      )}
    </Field>
  )
}
export function Check({ children, checked, onChange, disabled }: { children: ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1.5 text-sm text-stone-800">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-5 shrink-0 accent-amber-700" />
      <span>{children}</span>
    </label>
  )
}

const STATUS_TONE: Record<string, string> = {
  published: "bg-emerald-50 text-emerald-900 ring-emerald-200", approved: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  submitted: "bg-sky-50 text-sky-900 ring-sky-200", screening: "bg-sky-50 text-sky-900 ring-sky-200", review: "bg-sky-50 text-sky-900 ring-sky-200",
  revision: "bg-amber-50 text-amber-900 ring-amber-300", rejected: "bg-red-50 text-red-900 ring-red-200",
}
export function Pill({ children, tone = "bg-stone-100 text-stone-800 ring-stone-200" }: { children: ReactNode; tone?: string }) {
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset [&_svg]:size-3.5", tone)}>{children}</span>
}
export const StatusPill = ({ status }: { status: string }) => <Pill tone={STATUS_TONE[status]}>{STATUS[status as PaperStatus] ?? status}</Pill>

export function Section({ title, children, action, id }: { title: string; children: ReactNode; action?: ReactNode; id?: string }) {
  const tr = useTr()
  return (
    <section id={id} className={`${CARD} scroll-mt-24 p-5 sm:p-6`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-playfair text-xl font-semibold text-stone-900">{tr(title)}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  const tr = useTr()
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
      <p className="font-playfair text-xl font-semibold text-stone-900">{tr(title)}</p>
      {children && <div className="mx-auto mt-2 max-w-lg text-sm text-stone-600">{children}</div>}
    </div>
  )
}
/** The database can't be reached, or its migrations haven't been applied yet. */
export function Unavailable() {
  const tr = useTr()
  return <Empty title={tr("The research library isn't available right now")}>{tr("Please try again later.")}</Empty>
}

export function When({ at, time }: { at: string; time?: boolean }) {
  useLocale()
  // UTC on both sides, so the server and the browser write the same text.
  return <time dateTime={at}>{dateTime("en-GB", { day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit" } : {}), timeZone: "UTC" }).format(new Date(at))}{time ? " UTC" : ""}</time>
}

export function Problem({ error }: { error: { message: string; needs?: string } | null }) {
  const tr = useTr()
  if (!error) return null
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
      {tr(error.message)} {error.needs === "two-step" && <Link href="/account/security" className="font-semibold underline">{tr("Two-step sign-in")}</Link>}
    </p>
  )
}

/** Changes that move a whole page on. React sometimes never shows a router.refresh(), and a paper that still says "Draft" after it was sent looks like a failure. */
const RELOAD: ReadonlySet<ChangeName> = new Set(["join", "submit", "withdraw", "consent", "answerReview", "sendReview", "decide"])

/** Runs one change, then shows the page again with the new data. */
export function useChange() {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ message: string; needs?: string } | null>(null)
  const run = useCallback(
    async <N extends ChangeName>(name: N, input: ChangeInput<N>, { key = name as string, refresh = true } = {}): Promise<ChangeResult> => {
      setBusy(key)
      setError(null)
      const result = await change(name, input).catch((): ChangeResult => ({ ok: false, message: "Couldn't reach the server. Please try again." }))
      if (result.ok && refresh && RELOAD.has(name)) {
        window.location.reload()
        return result
      }
      setBusy(null)
      if (!result.ok) setError(result)
      else if (refresh) router.refresh()
      return result
    },
    [router],
  )
  return { run, busy, error, setError }
}

/**
 * Asks a guest to sign in without leaving the page, then does what they wanted. The page is loaded
 * again at the same address (the reader keeps its page number there), now with their account.
 */
export function useSignIn(title: string, text: string, next?: string) {
  const pathname = usePathname()
  const [then, setThen] = useState<{ go?: () => unknown } | null>(null)
  const dialog = (
    <SignInDialog
      open={!!then}
      title={title}
      text={text}
      next={next ?? pathname}
      onClose={() => setThen(null)}
      onSignedIn={() => {
        const go = then?.go
        setThen(null)
        void Promise.resolve(go?.()).finally(() => window.location.reload())
      }}
    />
  )
  return { ask: (go?: () => unknown) => setThen({ go }), dialog }
}
