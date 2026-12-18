"use client"

import { useState } from "react"
import Link from "next/link"
import { Check, Ellipsis, ThumbsUp, UserPlus, X } from "lucide-react"
import { NorthIndianChart } from "@/components/charts/north/NorthIndianChart"
import { SouthIndianChart } from "@/components/charts/south/SouthIndianChart"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import { Btn, Problem, useChange, useSignIn, When } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { PLANET_ABBR, SIGNS, type PlanetId } from "@/lib/astro/constants"
import { BODIES, type Birth, type Body, type Person, type Relation } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { Trouble, useConnect } from "./kit"

const SMALL = "min-h-9 rounded-lg px-5"

/** Follow, connect and block. The database decides; this only offers what makes sense now. */
export function PersonActions({ person: p, signedIn }: { person: Pick<Person, "id" | "slug" | "relation" | "allowConnect" | "allowFollow" | "following" | "blocked">; signedIn: boolean }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const old = useChange()
  const [ending, setEnding] = useState(false)
  const { ask, dialog } = useSignIn("Sign in to connect", "Your connections and the people you follow are kept in your account.", personHref(p.slug))
  const request = () => run("request", { p_user: p.id })
  const follow = (p_on: boolean) => old.run("follow", { p_researcher: p.id, p_on })
  const answer = (p_accept: boolean) => void run("answer", { p_user: p.id, p_accept }, String(p_accept))
  const by: Record<Relation, React.ReactNode> = {
    none: p.allowConnect && <Btn tone="plain" className={SMALL} busy={busy === "request"} onClick={() => void (signedIn ? request() : ask(request))}><UserPlus aria-hidden />{tr("Connect")}</Btn>,
    sent: <Btn tone="plain" className={SMALL} busy={!!busy} onClick={() => void run("disconnect", { p_user: p.id })}>{tr("Cancel request")}</Btn>,
    received: (
      <>
        <Btn className={SMALL} busy={busy === "true"} onClick={() => answer(true)}><Check aria-hidden />{tr("Accept")}</Btn>
        <Btn tone="plain" className={SMALL} busy={busy === "false"} onClick={() => answer(false)}>{tr("Decline")}</Btn>
      </>
    ),
    connected: ending ? (
      <Btn tone="danger" className={SMALL} busy={!!busy} onClick={() => void run("disconnect", { p_user: p.id })}>{tr("Remove connection")}</Btn>
    ) : (
      <Btn tone="plain" className={SMALL} onClick={() => setEnding(true)}><Check aria-hidden />{tr("Connected")}</Btn>
    ),
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {p.blocked && <Btn className={SMALL} busy={old.busy === "block"} onClick={() => void old.run("block", { p_researcher: p.id, p_on: false })}>{tr("Unblock")}</Btn>}
        {!p.blocked && (p.allowFollow || p.following) && <Btn tone={p.following ? "plain" : "primary"} className={SMALL} busy={old.busy === "follow"} aria-pressed={p.following} onClick={() => void (signedIn ? follow(!p.following) : ask(() => follow(true)))}>{p.following ? tr("Following") : tr("Follow")}</Btn>}
        {!p.blocked && by[p.relation]}
        {signedIn && !p.blocked && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={tr("More")} className="inline-flex size-9 items-center justify-center rounded-lg text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"><Ellipsis className="size-5" aria-hidden /></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem className="text-red-700" onSelect={() => void old.run("block", { p_researcher: p.id, p_on: true })}>{tr("Block")}</DropdownMenuItem></DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <Trouble error={error} />
      <Problem error={old.error} />
      {dialog}
    </div>
  )
}

/** Skills are what people say about themselves; the number beside one is how many connections agree. */
export function Skills({ person: p }: { person: Pick<Person, "id" | "own" | "relation" | "skills"> }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  return (
    <div className="space-y-3">
      <ul className="divide-y divide-stone-200">
        {p.skills.map((s) => (
          <li key={s.skill} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0">
            <div className="min-w-0">
              <p className="font-medium text-stone-900">{s.skill}</p>
              {s.count > 0 && (
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-stone-600">
                  <span>{s.count === 1 ? tr("Endorsed by 1 connection") : tr("Endorsed by {n} connections", { n: s.count })}</span>
                  {s.by.map((b) => (
                    <span key={b.id} className="inline-flex items-center">
                      <Link href={personHref(b.slug)} className={LINK}>{b.name}</Link>
                      {p.own && <button type="button" disabled={!!busy} aria-label={tr("Remove this endorsement by {name}", { name: b.name })} onClick={() => void run("hideEndorsement", { p_endorser: b.id, p_skill: s.skill })} className="inline-flex size-8 items-center justify-center rounded-full hover:bg-stone-100"><X className="size-3.5" aria-hidden /></button>}
                    </span>
                  ))}
                </p>
              )}
            </div>
            {p.relation === "connected" && <Btn tone="plain" busy={busy === s.skill} aria-pressed={s.mine} onClick={() => void run("endorse", { p_user: p.id, p_skill: s.skill, p_on: !s.mine }, s.skill)}><ThumbsUp aria-hidden />{s.mine ? tr("Endorsed") : tr("Endorse")}</Btn>}
          </li>
        ))}
      </ul>
      <Trouble error={error} />
    </div>
  )
}

/** Only what the owner opened to this viewer arrives here; nothing else is on the page or in its source. */
export function BirthDetails({ birth: b }: { birth: Birth }) {
  const tr = useTr()
  const [style] = useChartStyle()
  const Chart = style === "north" ? NorthIndianChart : SouthIndianChart
  const facts = [["Date of birth", b.date && <When key="d" at={`${b.date}T00:00:00Z`} />], ["Exact time of birth", b.time], ["Place of birth", b.place]] as const
  const signs = (Object.keys(b.placements ?? {}) as Body[]).sort((x, y) => BODIES.indexOf(x) - BODIES.indexOf(y))
  return (
    <div data-nosnippet className="grid gap-8 md:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
      {(b.placements || facts.some(([, v]) => v)) && <div className="space-y-5">
        {facts.some(([, v]) => v) && (
          <dl className="space-y-3">
            {facts.map(([label, v]) => v && <div key={label}><dt className="text-sm text-stone-600">{tr(label)}</dt><dd className="font-medium text-stone-900">{v}</dd></div>)}
          </dl>
        )}
        {b.placements && (
          <dl className="divide-y divide-stone-200">
            {signs.map((k) => <div key={k} className="flex justify-between gap-4 py-2.5 text-sm"><dt className="text-stone-600">{tr(k)}</dt><dd className="font-medium text-stone-900">{tr(SIGNS[b.placements![k]!].name)}</dd></div>)}
          </dl>
        )}
      </div>}
      {b.chart && <div className="mx-auto w-full max-w-sm"><Chart title={tr("Rashi")} ascendantSign={b.chart.Ascendant} planets={(Object.keys(PLANET_ABBR) as PlanetId[]).map((id) => ({ id, abbr: tr(PLANET_ABBR[id]), sign: b.chart![id] }))} /></div>}
    </div>
  )
}
