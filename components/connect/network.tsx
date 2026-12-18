"use client"

import Link from "next/link"
import { Btn, Problem, useChange } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { KINDS, type Contact, type NetworkView } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { Face, Trouble, useConnect } from "./kit"

/** One person in a list of your network, with the one or two things you can do about them there. */
export function ContactRow({ person: p, view }: { person: Contact; view?: NetworkView }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const old = useChange()
  const answer = (p_accept: boolean) => void run("answer", { p_user: p.id, p_accept }, String(p_accept))
  const end = (label: string) => <Btn tone="plain" busy={!!busy} onClick={() => void run("disconnect", { p_user: p.id })}>{tr(label)}</Btn>
  return (
    <li className="space-y-2 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        <Face person={p} size="size-12" />
        <div className="min-w-40 flex-1">
          <p className="font-semibold text-stone-900">{p.slug ? <Link href={personHref(p.slug)} className={LINK}>{p.name}</Link> : p.name}</p>
          <p className="line-clamp-2 text-sm text-stone-600">{p.headline || tr(KINDS[p.kind])}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {view === "received" && <><Btn busy={busy === "true"} onClick={() => answer(true)}>{tr("Accept")}</Btn><Btn tone="plain" busy={busy === "false"} onClick={() => answer(false)}>{tr("Decline")}</Btn></>}
          {view === "sent" && end("Cancel request")}
          {view === "connections" && end("Remove connection")}
          {view === "following" && <Btn tone="plain" busy={!!old.busy} onClick={() => void old.run("follow", { p_researcher: p.id, p_on: false })}>{tr("Unfollow")}</Btn>}
          {view === "blocked" && <Btn tone="plain" busy={!!old.busy} onClick={() => void old.run("block", { p_researcher: p.id, p_on: false })}>{tr("Unblock")}</Btn>}
        </div>
      </div>
      <Trouble error={error} />
      <Problem error={old.error} />
    </li>
  )
}
