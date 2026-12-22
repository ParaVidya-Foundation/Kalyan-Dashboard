"use client"

import Link from "next/link"
import { Btn, Problem, useChange } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { KINDS, type Contact, type NetworkView } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { change } from "@/lib/connect/actions"
import { Face, Trouble, useConnect } from "./kit"
import { announce } from "./live"

/** One person in a list of your network, with the one or two things you can do about them there. A follower who hides their profile has no name here. */
export function ContactRow({ person: p, view }: { person: Contact; view?: NetworkView }) {
  const tr = useTr()
  const { act, busy, error } = useConnect()
  const old = useChange()
  const follow = (on: boolean) => act("follow", () => change("follow", { p_user: p.id, p_on: on }), "refresh").then((r) => r.ok && announce("network"))
  return (
    <li className="space-y-2 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <Face person={{ ...p, name: p.name ?? "?" }} size="size-12" />
        <div className="min-w-40 flex-1">
          <p className="font-semibold text-stone-900">{p.slug && p.name ? <Link href={personHref(p.slug)} className={LINK}>{p.name}</Link> : p.name ?? tr("A reader")}</p>
          <p className="line-clamp-2 text-sm text-stone-600">{p.headline || tr(KINDS[p.kind])}</p>
          {view !== "blocked" && p.following && p.followsYou && <p className="text-xs font-medium text-stone-600">{tr("Mutual follow")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {view === "followers" && !p.following && p.slug && <Btn busy={busy === "follow"} onClick={() => void follow(true)}>{tr("Follow back")}</Btn>}
          {view === "followers" && <Btn tone="plain" busy={busy === "remove"} onClick={() => void act("remove", () => change("removeFollower", { p_user: p.id }), "refresh").then((r) => r.ok && announce("network"))}>{tr("Remove")}</Btn>}
          {view === "following" && <Btn tone="plain" busy={busy === "follow"} onClick={() => void follow(false)}>{tr("Unfollow")}</Btn>}
          {view === "blocked" && <Btn tone="plain" busy={!!old.busy} onClick={() => void old.run("block", { p_researcher: p.id, p_on: false })}>{tr("Unblock")}</Btn>}
        </div>
      </div>
      <Trouble error={error} />
      <Problem error={old.error} />
    </li>
  )
}
