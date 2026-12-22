"use client"

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react"
import { Check, Loader2, X } from "lucide-react"
import { INPUT } from "@/components/research/library/styles"
import { Switch } from "@/components/ui/switch"
import type { AccountResult } from "@/lib/account/actions"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** The pieces every settings page is made of. Labels given as plain text are translated. */

export const offline = (): AccountResult => ({ ok: false, message: "Couldn't reach the server. Please try again." })

type SaveState = { kind: "idle" | "saving" | "saved" } | { kind: "error"; message: string }
/**
 * Saves a choice as soon as it is made. The control changes at once; when saving fails, `undo` puts it back
 * and the reason is shown.
 */
export function useAutosave() {
  const [state, setState] = useState<SaveState>({ kind: "idle" })
  const last = useRef(0)
  const save = useCallback(async (work: () => Promise<{ ok: boolean; message?: string }>, undo?: () => void) => {
    const mine = ++last.current
    setState({ kind: "saving" })
    const result = await work().catch(offline)
    if (!result.ok) {
      undo?.()
      setState({ kind: "error", message: result.message ?? "Something went wrong. Please try again." })
    } else if (mine === last.current) setState({ kind: "saved" })
    return result.ok
  }, [])
  return { save, state }
}

function SaveMark({ state }: { state: SaveState }) {
  const tr = useTr()
  return (
    <span role="status" className="inline-flex min-h-5 items-center gap-1.5 text-xs font-medium text-stone-600">
      {state.kind === "saving" && <><Loader2 className="size-3.5 animate-spin" aria-hidden />{tr("Saving…")}</>}
      {state.kind === "saved" && <><Check className="size-3.5 text-emerald-700" aria-hidden />{tr("Saved.")}</>}
    </span>
  )
}

export function PageTitle({ title, children }: { title: string; children: string }) {
  const tr = useTr()
  return (
    <header>
      <h2 className="text-2xl font-semibold tracking-tight text-stone-950">{tr(title)}</h2>
      <p className="mt-1 max-w-prose text-sm text-stone-600">{tr(children)}</p>
    </header>
  )
}

/** A card of rows. `state` shows how saving went, for groups that save by themselves. */
export function Group({ title, desc, state, danger, id, children }: { title: string; desc?: string; state?: SaveState; danger?: boolean; id?: string; children: ReactNode }) {
  const tr = useTr()
  return (
    <section id={id} aria-labelledby={`${title}-h`.replaceAll(" ", "-")} className={cn("scroll-mt-28 overflow-hidden rounded-2xl border bg-white", danger ? "border-red-200" : "border-stone-200")}>
      <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-1 border-b px-4 py-4 sm:px-6", danger ? "border-red-100 bg-red-50/60" : "border-stone-100")}>
        <div className="min-w-0">
          <h3 id={`${title}-h`.replaceAll(" ", "-")} className={cn("text-base font-semibold", danger ? "text-red-900" : "text-stone-950")}>{tr(title)}</h3>
          {desc && <p className="mt-0.5 max-w-prose text-sm text-stone-600">{tr(desc)}</p>}
        </div>
        {state && <SaveMark state={state} />}
      </div>
      {state?.kind === "error" && <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-3 text-sm text-red-900 sm:px-6">{tr(state.message)}</p>}
      <div className="divide-y divide-stone-100">{children}</div>
    </section>
  )
}

/** One setting: what it is on the left, its control on the right (below it on phones). */
export function Row({ label, desc, htmlFor, badge, children, inline }: { label: ReactNode; desc?: ReactNode; htmlFor?: string; badge?: ReactNode; children?: ReactNode; /** Stays on one line on phones, for switches and small buttons. */ inline?: boolean }) {
  const tr = useTr()
  const Name = htmlFor ? "label" : "p"
  return (
    <div className={cn("flex gap-x-6 gap-y-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6", inline ? "items-center justify-between" : "flex-col")}>
      <div className="min-w-0 flex-1">
        <Name htmlFor={htmlFor} className="flex flex-wrap items-center gap-2 break-words text-sm font-medium text-stone-950">{tr(label)}{badge}</Name>
        {desc && <p id={htmlFor && `${htmlFor}-d`} className="mt-0.5 max-w-prose break-words text-sm text-stone-600">{tr(desc)}</p>}
      </div>
      {children && <div className="flex shrink-0 flex-wrap items-center gap-2 max-sm:has-[select]:w-full">{children}</div>}
    </div>
  )
}

export function ToggleRow({ label, desc, checked, onChange, disabled }: { label: string; desc?: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  const id = useId()
  return (
    <Row label={label} desc={desc} htmlFor={id} inline>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} aria-describedby={desc && `${id}-d`}
        className="relative h-6 w-11 after:absolute after:-inset-2.5 data-[state=checked]:bg-amber-700 data-[state=unchecked]:bg-stone-400 [&>span]:size-5 [&>span]:data-[state=checked]:translate-x-[1.3rem] [&>span]:data-[state=unchecked]:translate-x-px" />
    </Row>
  )
}

export function SelectRow<K extends string>({ label, desc, value, options, onChange, translated = true, disabled }: { label: string; desc?: string; value: K; options: [K, string][]; onChange: (v: K) => void; translated?: boolean; disabled?: boolean }) {
  const tr = useTr()
  const id = useId()
  return (
    <Row label={label} desc={desc} htmlFor={id}>
      <select id={id} value={value} disabled={disabled} aria-describedby={desc && `${id}-d`} onChange={(e) => onChange(e.target.value as K)} className={cn(INPUT, "min-h-11 sm:w-60")}>
        {options.map(([k, text]) => <option key={k} value={k}>{translated ? tr(text) : text}</option>)}
      </select>
    </Row>
  )
}

export const entries = <K extends string>(o: Record<K, string>) => Object.entries(o) as [K, string][]

export const Tag = ({ children, on }: { children: ReactNode; on?: boolean }) => (
  <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", on ? "bg-emerald-100 text-emerald-900" : "bg-stone-100 text-stone-700")}>{children}</span>
)

/** How an action went. */
export function Outcome({ result }: { result: AccountResult | null }) {
  const tr = useTr()
  if (!result?.message) return null
  return <p role={result.ok ? "status" : "alert"} className={cn("rounded-xl border px-4 py-3 text-sm", result.ok ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-red-200 bg-red-50 text-red-900")}>{tr(result.message)}</p>
}

/** The browser's own modal: it keeps the focus inside, closes with Escape and gives the focus back. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const tr = useTr()
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const box = ref.current
    if (box && !box.open) box.showModal()
    return () => box?.close()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-0 text-left font-inter text-stone-900 shadow-2xl backdrop:bg-stone-950/50">
      <div className="p-5 sm:p-6">
        <div className="mb-3 flex items-start justify-between gap-4">
          <h2 id={id} className="text-lg font-semibold">{tr(title)}</h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label={tr("Close")} className="-m-2.5 grid size-11 shrink-0 place-items-center rounded-full text-stone-600 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-amber-600"><X className="size-5" aria-hidden /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
