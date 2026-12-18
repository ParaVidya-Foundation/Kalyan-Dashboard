"use client"

import Link from "next/link"
import { BadgeCheck, Building2 } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { personHref, type PersonCard as Card } from "@/lib/research/types"
import { Btn, Pill, Problem, useChange, useSignIn } from "./kit"
import { CARD } from "./styles"

export function Verified({ identity, affiliation }: { identity: boolean; affiliation: boolean }) {
  const tr = useTr()
  return (
    <>
      {identity && <Pill tone="bg-emerald-50 text-emerald-900 ring-emerald-200"><BadgeCheck aria-hidden />{tr("Identity checked")}</Pill>}
      {affiliation && <Pill tone="bg-emerald-50 text-emerald-900 ring-emerald-200"><Building2 aria-hidden />{tr("Affiliation checked")}</Pill>}
    </>
  )
}

export function PersonCard({ person: p }: { person: Card }) {
  const tr = useTr()
  return (
    <article className={`${CARD} relative h-full p-5 focus-within:border-amber-600 hover:border-amber-500`}>
      <h2 className="font-playfair text-xl font-semibold text-stone-900"><Link href={personHref(p.slug)} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">{p.name}</Link></h2>
      {(p.headline || p.affiliation) && <p className="mt-1 text-sm text-stone-700">{p.headline || p.affiliation}</p>}
      <div className="mt-3 flex flex-wrap gap-2"><Verified identity={p.identityVerified} affiliation={p.affiliationVerified} /></div>
      {p.expertise.length > 0 && <p className="mt-3 text-sm text-stone-600">{p.expertise.slice(0, 5).join(", ")}</p>}
      <p className="mt-3 text-xs text-stone-600">{p.papers === 1 ? tr("1 paper") : tr("{n} papers", { n: p.papers })}</p>
    </article>
  )
}

export function FollowButtons({ id, path, following, blocked, allowFollow, signedIn }: { id: string; path: string; following: boolean; blocked: boolean; allowFollow: boolean; signedIn: boolean }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const { ask, dialog } = useSignIn("Sign in to follow researchers", "You'll see their new papers in your notifications.", path)
  const follow = (on: boolean) => run("follow", { p_researcher: id, p_on: on })
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {allowFollow && !blocked && <Btn tone={following ? "plain" : "primary"} busy={busy === "follow"} aria-pressed={following} onClick={() => void (signedIn ? follow(!following) : ask(() => follow(true)))}>{following ? tr("Following") : tr("Follow")}</Btn>}
        {signedIn && <Btn tone="plain" busy={busy === "block"} onClick={() => void run("block", { p_researcher: id, p_on: !blocked })}>{blocked ? tr("Unblock") : tr("Block")}</Btn>}
      </div>
      <Problem error={error} />
      {dialog}
    </div>
  )
}
