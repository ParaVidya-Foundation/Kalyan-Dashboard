"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { CalendarDays, Check, Clock, Ellipsis, MapPin, ThumbsUp, UserPlus, X } from "lucide-react"
import { NorthIndianChart } from "@/components/charts/north/NorthIndianChart"
import { SouthIndianChart } from "@/components/charts/south/SouthIndianChart"
import { useChartStyle } from "@/components/i18n/i18n-sync"
import { Btn, Problem, useChange, useSignIn, When } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { PLANET_ABBR, SIGNS, type PlanetId } from "@/lib/astro/constants"
import { change } from "@/lib/connect/actions"
import { BODIES, type Birth, type Body, type FollowState, type Person } from "@/lib/connect/types"
import { formatBirthTime } from "@/lib/format-birth"
import { useTr } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { cn } from "@/lib/utils"
import { Trouble, useConnect } from "./kit"
import { announce } from "./live"

const SMALL = "min-h-9 rounded-lg px-5"

/**
 * Follow and block. The button shows what the database answered (connect_follow), not a guess; the
 * rest of the page, the other tabs and the other person's pages learn of it through ./live.
 */
export function PersonActions({ person: p, signedIn }: { person: Pick<Person, "id" | "slug" | "allowFollow" | "following" | "followsYou" | "blocked">; signedIn: boolean }) {
  const tr = useTr()
  const { act, busy, error } = useConnect()
  const old = useChange()
  const [state, setState] = useState({ following: p.following, followsYou: p.followsYou })
  // A newer page (after a refresh) knows better than what this button remembers.
  useEffect(() => setState({ following: p.following, followsYou: p.followsYou }), [p.following, p.followsYou])
  const { ask, dialog } = useSignIn("Sign in to follow", "The people you follow are kept in your account.", personHref(p.slug))
  const follow = async (on: boolean) => {
    const r = await act("follow", () => change("follow", { p_user: p.id, p_on: on }), "nothing")
    if (!r.ok) return
    const now = r.data as FollowState
    setState({ following: now.following, followsYou: now.followsYou })
    // The header bell (./notifications) then shows the page again with the new counts.
    announce("network")
  }
  const mutual = state.following && state.followsYou
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {p.blocked && <Btn className={SMALL} busy={old.busy === "block"} onClick={() => void old.run("block", { p_researcher: p.id, p_on: false })}>{tr("Unblock")}</Btn>}
        {!p.blocked && (p.allowFollow || state.following) && (
          <Btn tone={state.following ? "plain" : "primary"} className={SMALL} busy={busy === "follow"} aria-pressed={state.following}
            onClick={() => void (signedIn ? follow(!state.following) : ask(() => follow(true)))}>
            {state.following ? <><Check aria-hidden />{tr("Following")}</> : <><UserPlus aria-hidden />{state.followsYou ? tr("Follow back") : tr("Follow")}</>}
          </Btn>
        )}
        {!p.blocked && (mutual || state.followsYou) && <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-700">{mutual ? tr("Mutual follow") : tr("Follows you")}</span>}
        {signedIn && !p.blocked && (
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={tr("More")} className="inline-flex size-9 items-center justify-center rounded-lg text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"><Ellipsis className="size-5" aria-hidden /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {state.followsYou && <DropdownMenuItem onSelect={() => void act("remove", () => change("removeFollower", { p_user: p.id }), "refresh").then((r) => r.ok && (setState((v) => ({ ...v, followsYou: false })), announce("network")))}>{tr("Remove follower")}</DropdownMenuItem>}
              <DropdownMenuItem className="text-red-700" onSelect={() => void old.run("block", { p_researcher: p.id, p_on: true })}>{tr("Block")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <Trouble error={error} />
      <Problem error={old.error} />
      {dialog}
    </div>
  )
}

/** Skills are what people say about themselves; the number beside one is how many people who follow each other with them agree. */
export function Skills({ person: p }: { person: Pick<Person, "id" | "own" | "following" | "followsYou" | "skills"> }) {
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
                  <span>{s.count === 1 ? tr("Endorsed by 1 person") : tr("Endorsed by {n} people", { n: s.count })}</span>
                  {s.by.map((b) => (
                    <span key={b.id} className="inline-flex items-center">
                      <Link href={personHref(b.slug)} className={LINK}>{b.name}</Link>
                      {p.own && <button type="button" disabled={!!busy} aria-label={tr("Remove this endorsement by {name}", { name: b.name })} onClick={() => void run("hideEndorsement", { p_endorser: b.id, p_skill: s.skill })} className="inline-flex size-8 items-center justify-center rounded-full hover:bg-stone-100"><X className="size-3.5" aria-hidden /></button>}
                    </span>
                  ))}
                </p>
              )}
            </div>
            {p.following && p.followsYou && <Btn tone="plain" busy={busy === s.skill} aria-pressed={s.mine} onClick={() => void run("endorse", { p_user: p.id, p_skill: s.skill, p_on: !s.mine }, s.skill)}><ThumbsUp aria-hidden />{s.mine ? tr("Endorsed") : tr("Endorse")}</Btn>}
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
  const facts = [["Date of birth", CalendarDays, b.date && <When key="d" at={`${b.date}T00:00:00Z`} />], ["Exact time of birth", Clock, b.time && formatBirthTime(b.time)], ["Place of birth", MapPin, b.place]] as const
  const signs = (Object.keys(b.placements ?? {}) as Body[]).sort((x, y) => BODIES.indexOf(x) - BODIES.indexOf(y))
  const told = facts.some(([, , v]) => v)
  const text = told || signs.length > 0
  return (
    <div data-nosnippet className={cn("overflow-hidden rounded-2xl border border-stone-200 bg-white", text && b.chart ? "lg:grid lg:grid-cols-[minmax(0,1fr)_24rem]" : "max-w-xl")}>
      {text && (
        <div className="divide-y divide-stone-200">
          {told && (
            <dl className="divide-y divide-stone-200">
              {facts.map(([label, Icon, v]) => v && (
                <div key={label} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-800"><Icon className="size-5" aria-hidden /></span>
                  <div className="min-w-0"><dt className="text-sm text-stone-600">{tr(label)}</dt><dd className="break-words font-semibold text-stone-900">{v}</dd></div>
                </div>
              ))}
            </dl>
          )}
          {signs.length > 0 && (
            <dl className="grid gap-x-8 px-5 py-3 sm:grid-cols-2 sm:px-6">
              {signs.map((k) => <div key={k} className="flex justify-between gap-4 py-2 text-sm"><dt className="text-stone-600">{tr(k)}</dt><dd className="font-medium text-stone-900">{tr(SIGNS[b.placements![k]!].name)}</dd></div>)}
            </dl>
          )}
        </div>
      )}
      {b.chart && (
        <figure className={cn("bg-stone-50 p-5 sm:p-6", text && "border-t border-stone-200 lg:border-l lg:border-t-0")}>
          <figcaption className="mb-4 text-center text-sm font-semibold text-stone-900">{tr("Birth chart")}</figcaption>
          <div className="mx-auto w-full max-w-xs"><Chart title={tr("Rashi")} ascendantSign={b.chart.Ascendant} planets={(Object.keys(PLANET_ABBR) as PlanetId[]).map((id) => ({ id, abbr: tr(PLANET_ABBR[id]), sign: b.chart![id] }))} /></div>
        </figure>
      )}
    </div>
  )
}
