"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Eye, EyeOff, History, Loader2, Plus, RotateCcw, Save, Send } from "lucide-react"
import { loadContent } from "@/lib/numerology/client"
import { BUILT_IN } from "@/lib/numerology/content"
import { buildReport } from "@/lib/numerology/report"
import { canHide, KIND_IDS, KINDS, mergeContent, type Content, type Kind } from "@/lib/numerology/types"
import { cn } from "@/lib/utils"
import { LoShuReport } from "./lo-shu-report"

type Row = { kind: Kind; key: string; published: unknown; draft: unknown; hidden: boolean; updated_at: string }
type Revision = { id: number; action: string; data: unknown; note: string | null; created_at: string }
type Item = { id: string } & Record<string, unknown>

const NAMES: Record<Kind, string> = { source: "Sources", method: "Methods", number: "Numbers 1 to 9", plane: "Lines", aspect: "Parts of life", combination: "Combinations", template: "Sentences of the combined reading", recommendation: "Recommendations", remedy: "Traditional remedies" }
const CONDITION = { present: [] as number[], missing: [] as number[], repeated: [] as number[], complete: [] as string[], empty: [] as string[], driver: [] as number[], conductor: [] as number[] }
/** What a new item starts from. Numbers, lines and sentences are a fixed set. */
const NEW: Partial<Record<Kind, object>> = {
  source: { title: "", url: "https://", note: "" },
  method: { version: 1, name: "", summary: "", adds: [], rules: [], enabled: false, sources: [] },
  aspect: { section: "personality", order: 9, title: "", readings: [{ n: 1, present: "", repeated: "", missing: "" }], sources: [] },
  combination: { title: "", when: CONDITION, text: "", sources: [] },
  recommendation: { title: "", when: CONDITION, text: "", sources: [] },
  remedy: { title: "", when: CONDITION, text: "", tradition: "", sources: [] },
}
const DIGIT_LISTS = new Set(["present", "missing", "repeated", "driver", "conductor", "numbers"])
const HINTS: Record<string, string> = {
  when: "All given conditions must hold. Numbers are separated by commas; lines by their ids, one per row.",
  adds: "driver and conductor, one per row. Changing this changes the calculation and needs a higher version.",
  sources: "Ids of sources, one per row.", text: "Words in {braces} are filled in from the results. Keep them.",
}
const INPUT = "mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-normal text-stone-900 outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:bg-stone-100"
const BUTTON = "inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 text-sm font-medium text-stone-800 outline-none hover:bg-stone-50 focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50"
const label = (k: string) => k.charAt(0).toUpperCase() + k.slice(1).replace(/([A-Z])/g, " $1").toLowerCase()
const nameOf = (i: Item) => String(i.title || i.name || i.id)

/** Lists are edited as text; what is typed stays as typed until the field is left. */
function ListField({ value, digits, onChange, ...props }: { value: (string | number)[]; digits: boolean; onChange: (v: unknown) => void; "aria-label": string }) {
  const shown = value.join(digits ? ", " : "\n")
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  const done = () => onChange(digits ? text.split(/[\s,]+/).filter(Boolean).map(Number) : text.split("\n").map((x) => x.trim()).filter(Boolean))
  return <textarea {...props} rows={digits ? 1 : Math.max(2, value.length + 1)} value={text} onChange={(e) => setText(e.target.value)} onBlur={done} className={INPUT} />
}

function Field({ name, value, onChange }: { name: string; value: unknown; onChange: (v: unknown) => void }) {
  const hint = HINTS[name] && <span className="mt-0.5 block text-xs font-normal text-stone-600">{HINTS[name]}</span>
  const title = <span className="text-sm font-medium text-stone-800">{label(name)}</span>
  if (typeof value === "boolean") return <label className="flex min-h-10 items-center gap-2"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-amber-600" />{title}</label>
  if (typeof value === "number") return <label className="block max-w-32">{title}<input type="number" value={value} onChange={(e) => onChange(Number(e.target.value))} className={INPUT} /></label>
  if (Array.isArray(value) && !value.some((v) => typeof v === "object")) return <label className="block">{title}{hint}<ListField aria-label={label(name)} value={value} digits={DIGIT_LISTS.has(name)} onChange={onChange} /></label>
  if (Array.isArray(value))
    return (
      <fieldset className="space-y-3">
        <legend>{title}</legend>
        {value.map((v, i) => (
          <div key={i} className="rounded-xl border border-stone-200 p-3">
            <Fields value={v} onChange={(next) => onChange(value.map((x, j) => (j === i ? next : x)))} />
            {value.length > 1 && <button type="button" className={cn(BUTTON, "mt-3")} onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>}
          </div>
        ))}
        <button type="button" className={BUTTON} onClick={() => onChange([...value, { n: 1, present: "", repeated: "", missing: "" }])}><Plus aria-hidden className="size-4" />Add</button>
      </fieldset>
    )
  if (value && typeof value === "object") return <fieldset className="rounded-xl border border-stone-200 p-3"><legend className="px-1">{title}</legend>{hint}<Fields value={value} onChange={onChange} /></fieldset>
  const text = String(value ?? "")
  return <label className="block">{title}{hint}{text.length > 70 || /text|note|summary|meaning/.test(name) ? <textarea rows={Math.min(8, Math.ceil(text.length / 90) + 1)} value={text} onChange={(e) => onChange(e.target.value)} className={INPUT} /> : <input value={text} onChange={(e) => onChange(e.target.value)} className={INPUT} />}</label>
}
function Fields({ value, onChange }: { value: object; onChange: (v: object) => void }) {
  return <div className="space-y-3">{Object.entries(value).filter(([k]) => k !== "id").map(([k, v]) => <Field key={k} name={k} value={v} onChange={(next) => onChange({ ...value, [k]: next })} />)}</div>
}

/**
 * The editors' page for the Lo Shu content: change an item, see it in a real report, then publish.
 * Saved reports keep the text they were saved with. Needs `numerology.manage`.
 */
export function NumerologyAdmin() {
  const [rows, setRows] = useState<Row[]>([])
  const [content, setContent] = useState<Content>(BUILT_IN)
  const [state, setState] = useState<string>("loading")
  const [kind, setKind] = useState<Kind>("number")
  const [item, setItem] = useState<Item | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [history, setHistory] = useState<Revision[]>([])
  const [note, setNote] = useState("")
  const [preview, setPreview] = useState(false)
  const [date, setDate] = useState("1988-06-23")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    const r = await fetch("/api/admin/numerology", { cache: "no-store" }).catch(() => null)
    const body = await r?.json().catch(() => null)
    if (!r?.ok) return setState(r?.status === 404 ? "This page needs an account with the numerology.manage permission." : (body?.error ?? "The content couldn't be loaded. Please try again."))
    const next = body.rows as Row[]
    setRows(next)
    // From the rows and not from the public address, which may be a few minutes behind.
    const version = await loadContent().then((c) => c.version, () => BUILT_IN.version)
    setContent(mergeContent(BUILT_IN, next.filter((x) => x.hidden || x.published).map((x) => ({ kind: x.kind, key: x.key, data: x.published, hidden: x.hidden })), version))
    setState("ok")
  }, [])
  useEffect(() => void load(), [load])

  const rowOf = (k: Kind, id: string) => rows.find((r) => r.kind === k && r.key === id)
  const items = useMemo(() => {
    const all = new Map<string, Item>((BUILT_IN[kind] as unknown as Item[]).map((i) => [i.id, i]))
    for (const r of rows) if (r.kind === kind && (r.draft ?? r.published)) all.set(r.key, (r.draft ?? r.published) as Item)
    return [...all.values()]
  }, [kind, rows])

  const showHistory = (k: Kind, id: string) =>
    fetch(`/api/admin/numerology?kind=${k}&key=${encodeURIComponent(id)}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : { revisions: [] })).then((b) => setHistory(b.revisions), () => setHistory([]))
  const edit = (i: Item, fresh = false) => {
    setItem("when" in i ? { ...i, when: { ...CONDITION, ...(i.when as object) } } : i)
    setIsNew(fresh)
    setMessage(null)
    setPreview(false)
    setNote("")
    if (fresh) setHistory([])
    else void showHistory(kind, i.id)
  }

  const checked = item && KINDS[kind].safeParse(item)
  const problems = checked && !checked.success ? checked.error.issues.map((i) => `${i.path.map((p) => label(String(p))).join(" › ") || "Item"}: ${i.message}`) : []
  const report = useMemo(() => {
    if (!preview || !item || !checked?.success) return null
    const next = mergeContent(content, [{ kind, key: item.id, data: checked.data, hidden: false }])
    const method = kind === "method" && next.method.some((m) => m.id === item.id && m.enabled) ? item.id : next.method.find((m) => m.enabled)!.id
    try {
      return buildReport(date, method, next)
    } catch {
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `checked` follows from `item` and `kind`
  }, [preview, item, kind, date, content])

  const send = async (action: "draft" | "publish" | "hide" | "show" | "reset", done: string) => {
    if (!item) return
    setBusy(true)
    setMessage(null)
    const r = await fetch("/api/admin/numerology", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, kind, key: item.id, note: note.trim() || undefined, ...((action === "draft" || action === "publish") && { data: checked?.success ? checked.data : item }) }) }).catch(() => null)
    const body = await r?.json().catch(() => null)
    setMessage(r?.ok ? { ok: true, text: done } : { ok: false, text: body?.error ?? "The change couldn't be saved. Please try again." })
    if (r?.ok) {
      setIsNew(false)
      if (action === "reset") setItem((BUILT_IN[kind] as unknown as Item[]).find((i) => i.id === item.id) ?? null)
      await Promise.all([load(), showHistory(kind, item.id)])
    }
    setBusy(false)
  }

  if (state !== "ok") return <p role="status" className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-6 text-stone-700">{state === "loading" ? "Loading…" : state}</p>
  const row = item && rowOf(kind, item.id)

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="min-w-0">
        <h1 className="text-xl font-semibold text-stone-900">Lo Shu content</h1>
        <label className="mt-4 block text-sm font-medium text-stone-800">Kind
          <select value={kind} onChange={(e) => { setKind(e.target.value as Kind); setItem(null) }} className={INPUT}>{KIND_IDS.map((k) => <option key={k} value={k}>{NAMES[k]}</option>)}</select>
        </label>
        <ul className="mt-3 max-h-[60vh] space-y-0.5 overflow-y-auto">
          {items.map((i) => {
            const r = rowOf(kind, i.id)
            return (
              <li key={i.id}>
                <button type="button" onClick={() => edit(i)} className={cn("flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-amber-500", item?.id === i.id ? "bg-amber-100 text-amber-950" : "text-stone-700 hover:bg-stone-100")}>
                  <span className="min-w-0 truncate">{nameOf(i)}</span>
                  {r && <span className="shrink-0 text-xs text-stone-600">{r.hidden ? "hidden" : r.draft ? "draft" : r.published ? "edited" : ""}</span>}
                </button>
              </li>
            )
          })}
          {!items.length && <li className="px-2 py-1.5 text-sm text-stone-600">Nothing here yet.</li>}
        </ul>
        {NEW[kind] && <button type="button" className={cn(BUTTON, "mt-3")} onClick={() => edit({ id: "", ...NEW[kind] } as Item, true)}><Plus aria-hidden className="size-4" />New item</button>}
      </aside>

      {!item ? (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-stone-600">Choose an item to edit.</p>
      ) : (
        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto min-w-0 break-words text-lg font-semibold text-stone-900">{nameOf(item) || "New item"}</h2>
            <button type="button" aria-pressed={preview} disabled={!checked?.success} onClick={() => setPreview(!preview)} className={BUTTON}><Eye aria-hidden className="size-4" />{preview ? "Back to editing" : "Preview in a report"}</button>
          </div>
          {preview ? (
            <>
              <label className="block max-w-48 text-sm font-medium text-stone-800">Example date of birth<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={INPUT} /></label>
              {report ? <LoShuReport report={report} /> : <p className="text-stone-600">Enter a full date.</p>}
            </>
          ) : (
            <div className="rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
              {isNew && <label className="mb-3 block max-w-sm text-sm font-medium text-stone-800">Id<span className="block text-xs font-normal text-stone-600">Lower-case words joined by hyphens. It can&apos;t be changed later.</span><input value={item.id} onChange={(e) => setItem({ ...item, id: e.target.value })} className={INPUT} /></label>}
              <Fields value={item} onChange={(v) => setItem({ ...(v as Item), id: item.id })} />
            </div>
          )}
          {problems.length > 0 && <ul role="status" className="list-disc space-y-1 pl-5 text-sm text-red-700">{problems.slice(0, 6).map((p) => <li key={p}>{p}</li>)}</ul>}
          <label className="block text-sm font-medium text-stone-800">Note for the history (optional)<input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={INPUT} /></label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || !checked?.success} onClick={() => send("draft", "Draft saved. Readers still see the published text.")} className={BUTTON}><Save aria-hidden className="size-4" />Save draft</button>
            <button type="button" disabled={busy || !checked?.success} onClick={() => send("publish", "Published. New reports use it within a few minutes. Saved reports stay as they are.")} className={cn(BUTTON, "border-amber-500 bg-yellow-500 text-stone-900 hover:bg-yellow-400")}><Send aria-hidden className="size-4" />Publish</button>
            {!isNew && canHide(kind) && (row?.hidden ? <button type="button" disabled={busy} onClick={() => send("show", "Shown again.")} className={BUTTON}><Eye aria-hidden className="size-4" />Show</button> : <button type="button" disabled={busy} onClick={() => send("hide", "Hidden from new reports.")} className={BUTTON}><EyeOff aria-hidden className="size-4" />Hide</button>)}
            {row && (row.published || row.draft) && (BUILT_IN[kind] as { id: string }[]).some((i) => i.id === item.id) ? <button type="button" disabled={busy} onClick={() => confirm("Go back to the built-in text? The history is kept.") && send("reset", "Back to the built-in text.")} className={BUTTON}><RotateCcw aria-hidden className="size-4" />Use built-in text</button> : null}
            {busy && <Loader2 aria-hidden className="size-5 animate-spin text-stone-500" />}
          </div>
          {message && <p role="status" className={cn("text-sm", message.ok ? "text-emerald-800" : "text-red-700")}>{message.text}</p>}
          {history.length > 0 && (
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900"><History aria-hidden className="size-4" />History</h3>
              <ul className="mt-2 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white text-sm">
                {history.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <span className="text-stone-600">{new Date(h.created_at).toLocaleString()}</span><span className="font-medium">{h.action}</span><span className="min-w-0 flex-1 break-words text-stone-700">{h.note}</span>
                    {h.data ? <button type="button" onClick={() => { setItem(h.data as Item); setPreview(false) }} className="rounded font-medium text-amber-800 underline underline-offset-2">Load this version</button> : null}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
