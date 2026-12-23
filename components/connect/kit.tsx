"use client"

import { useCallback, useState, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BadgeCheck, Building2, GraduationCap, MailCheck, MapPin, Plus, Trash2 } from "lucide-react"
import { Btn, Pill, SelectField } from "@/components/research/library/kit"
import { CARD } from "@/components/research/library/styles"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { change } from "@/lib/connect/actions"
import { AUDIENCES, imageHref, KINDS, SYSTEMS, type Audience, type Card, type ChangeInput, type ChangeName, type FollowState, type Marks } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { personHref, type ChangeResult } from "@/lib/research/types"
import { cn } from "@/lib/utils"
import { announce } from "./live"

type Failure = { message: string; needs?: string }
/** Runs one change, then shows the page again with the new data. `go` leads to another page instead. */
export function useConnect() {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<Failure | null>(null)
  const act = useCallback(
    async (key: string, work: () => Promise<ChangeResult>, done: "refresh" | "nothing" | ((data: unknown) => string) = "refresh") => {
      setBusy(key)
      setError(null)
      const result = await work().catch((): ChangeResult => ({ ok: false, message: "Couldn't reach the server. Please try again." }))
      setBusy(null)
      if (!result.ok) setError(result)
      else if (typeof done === "function") router.push(done(result.data))
      else if (done === "refresh") router.refresh()
      return result
    },
    [router],
  )
  const run = useCallback(
    <N extends ChangeName>(name: N, input: ChangeInput<N>, key: string = name, done?: Parameters<typeof act>[2]) => act(key, () => change(name, input), done),
    [act],
  )
  return { run, act, busy, error, setError }
}

/** An error of the Connect pages, with the way out when the profile is what's missing. */
export function Trouble({ error }: { error: Failure | null }) {
  const tr = useTr()
  if (!error) return null
  const [href, label] = error.needs === "two-step" ? ["/account/security", "Two-step sign-in"] : /^(Create your|Your profile is private)/.test(error.message) ? ["/account/professional", "Professional profile"] : []
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
      {tr(error.message)} {href && label && <Link href={href} className="font-semibold underline">{tr(label)}</Link>}
    </p>
  )
}

export function Face({ person, size = "size-14 text-lg" }: { person: { name: string; slug: string | null; photo?: string | null }; size?: string }) {
  return (
    <Avatar className={cn("shrink-0 ring-1 ring-stone-200", size)}>
      {person.photo && person.slug && <AvatarImage src={imageHref(person.slug, "photo", person.photo)} alt="" />}
      <AvatarFallback className="bg-amber-100 font-playfair font-semibold text-amber-900" aria-hidden>{person.name.trim().charAt(0).toUpperCase()}</AvatarFallback>
    </Avatar>
  )
}

/** Where somebody is, under their bio. */
export const LocationTag = ({ children }: { children: ReactNode }) => <span className="flex w-fit max-w-full items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1 text-sm text-stone-700"><MapPin className="size-4 shrink-0 text-amber-700" aria-hidden /><span className="min-w-0 break-words">{children}</span></span>

const CHECKED = "bg-emerald-50 text-emerald-900 ring-emerald-200"
/** Green: checked by staff. Grey: confirmed by the account itself. Nothing a person merely says about themselves gets a mark. */
export function MarkPills({ marks, email }: { marks: Marks; email?: boolean }) {
  const tr = useTr()
  return (
    <>
      {marks.identity && <Pill tone={CHECKED}><BadgeCheck aria-hidden />{tr("Identity checked")}</Pill>}
      {marks.qualification && <Pill tone={CHECKED}><GraduationCap aria-hidden />{tr("Qualification checked")}</Pill>}
      {marks.affiliation && <Pill tone={CHECKED}><Building2 aria-hidden />{tr("Affiliation checked")}</Pill>}
      {email && marks.email && <Pill><MailCheck aria-hidden />{tr("E-mail confirmed")}</Pill>}
    </>
  )
}

export function PersonTile({ person: p, reason, children, signedIn }: { person: Card & { following?: boolean; mutual?: number }; reason?: ReactNode; children?: ReactNode; signedIn?: boolean }) {
  const tr = useTr()
  const topics = [...p.systems.map((s) => tr(SYSTEMS[s])), ...p.expertise]
  return (
    <article className={`${CARD} relative flex h-full flex-col p-5 transition-colors focus-within:border-amber-600 hover:border-amber-500`}>
      <div className="flex items-start gap-4">
        <Face person={p} />
        <div className="min-w-0">
          <h3 className="font-playfair text-lg font-semibold leading-snug text-stone-900"><Link href={personHref(p.slug)} className="break-words after:absolute after:inset-0 after:rounded-2xl focus:outline-none">{p.name}</Link></h3>
          <p className="break-all text-sm text-stone-600">@{p.slug}</p>
          <p className="text-sm text-stone-600">{[tr(KINDS[p.kind]), p.city, p.region, p.country].filter(Boolean).join(", ")}</p>
        </div>
      </div>
      {(p.headline || p.affiliation) && <p className="mt-3 line-clamp-2 text-sm text-stone-800">{p.headline || p.affiliation}</p>}
      {topics.length > 0 && <p className="mt-2 line-clamp-2 text-sm text-stone-600">{topics.slice(0, 5).join(", ")}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-4 text-xs text-stone-600">
        <MarkPills marks={p.marks} />
        {p.papers > 0 && <span>{p.papers === 1 ? tr("1 paper") : tr("{n} papers", { n: p.papers })}</span>}
      </div>
      {!reason && !!p.mutual && <p className="mt-3 text-xs text-stone-600">{p.mutual === 1 ? tr("Followed by 1 person you follow") : tr("Followed by {n} people you follow", { n: p.mutual })}</p>}
      {reason && <p className="mt-3 border-t border-stone-200 pt-3 text-xs font-medium text-amber-800">{reason}</p>}
      {signedIn && p.following !== undefined && <div className="relative z-10 mt-4"><TileFollow id={p.id} following={p.following} /></div>}
      {children && <div className="relative z-10 mt-4">{children}</div>}
    </article>
  )
}

/** Follow from a list. The button shows what the database answered. */
function TileFollow({ id, following }: { id: string; following: boolean }) {
  const tr = useTr()
  const { act, busy, error } = useConnect()
  const [on, setOn] = useState(following)
  const follow = async () => {
    const r = await act("follow", () => change("follow", { p_user: id, p_on: !on }), "nothing")
    if (!r.ok) return
    setOn((r.data as FollowState).following)
    announce("network")
  }
  return (
    <>
      <Btn tone={on ? "plain" : "primary"} className="min-h-9 w-full rounded-lg" busy={busy === "follow"} aria-pressed={on} onClick={() => void follow()}>{on ? tr("Following") : tr("Follow")}</Btn>
      <Trouble error={error} />
    </>
  )
}

/** Choose several from a short list. */
export function Choices<K extends string>({ label, options, value, onChange }: { label: string; options: Record<K, string>; value: K[]; onChange: (v: K[]) => void }) {
  const tr = useTr()
  return (
    <fieldset>
      <legend className="text-sm font-medium text-stone-800">{tr(label)}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {(Object.keys(options) as K[]).map((k) => {
          const on = value.includes(k)
          return (
            <label key={k} className={cn("inline-flex min-h-10 cursor-pointer items-center rounded-full border px-4 text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-amber-600 has-[:focus-visible]:ring-offset-2", on ? "border-amber-700 bg-amber-50 text-amber-950" : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50")}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => onChange(on ? value.filter((v) => v !== k) : [...value, k])} />
              {tr(options[k])}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

export const RANK: Record<Audience, number> = { public: 0, members: 1, followers: 2, private: 3 }
export function AudienceField<A extends Audience = Audience>({ label, value, onChange, hint, atMost = "public", className, choices = AUDIENCES as Partial<Record<Audience, string>> as Record<A, string> }: {
  label: string; value: A; onChange: (a: A) => void; hint?: ReactNode; atMost?: Audience; className?: string; choices?: Record<A, string>
}) {
  const tr = useTr()
  // A part can't be more open than the profile around it, so wider choices aren't offered.
  const open = (Object.keys(choices) as A[]).filter((k) => RANK[k] >= RANK[atMost])
  return <SelectField label={label} hint={hint} className={className} value={open.includes(value) ? value : open[0]} onChange={(v) => onChange(v as A)} options={open.map((k) => [k, tr(choices[k])])} />
}

/** A short list of rows that can be added and removed. */
export function Rows<R>({ rows, max, empty, add, onChange, children }: { rows: R[]; max: number; empty: R; add: string; onChange: (rows: R[]) => void; children: (row: R, set: (change: Partial<R>) => void) => ReactNode }) {
  const tr = useTr()
  return (
    <div className="space-y-3">
      {rows.map((row, i) => (
        <div key={i} className="flex flex-wrap items-end gap-3 border-b border-stone-100 pb-3 last-of-type:border-0">
          {children(row, (change) => onChange(rows.map((r, j) => (j === i ? { ...r, ...change } : r))))}
          <Btn tone="plain" className="px-3.5" aria-label={tr("Remove")} onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 aria-hidden /></Btn>
        </div>
      ))}
      {rows.length < max && <Btn tone="plain" onClick={() => onChange([...rows, empty])}><Plus aria-hidden />{tr(add)}</Btn>}
    </div>
  )
}
