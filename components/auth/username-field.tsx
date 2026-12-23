"use client"

import { useEffect, useState } from "react"
import { Check, Loader2 } from "lucide-react"
import { useTr } from "@/lib/i18n"
import type { NameParts } from "@/lib/names"
import { USERNAME_TROUBLE, type UsernameAnswer } from "@/lib/usernames"
import { cn } from "@/lib/utils"

type Status = "idle" | "checking" | "off" | NonNullable<UsernameAnswer["state"]>

/**
 * A username and what is known about it. With `current` (they have one) nothing changes until they type. Without it,
 * the username follows the name until they type or pick one. Asked a moment after typing stops.
 */
export function useUsername(name: NameParts, current?: string) {
  const [typed, setTyped] = useState<string | null>(null)
  const [answer, setAnswer] = useState<{ key: string; status: Status; ideas: string[] }>({ key: "", status: "idle", ideas: [] })
  const { first, middle, last } = name
  const clean = (typed ?? "").trim().toLowerCase()
  const asked = clean === current ? "" : clean
  const nothing = !asked && !(first.trim() && last.trim())
  const key = [asked, first, middle, last].join("\n")
  useEffect(() => {
    if (nothing) return
    const stop = new AbortController()
    const wait = setTimeout(async () => {
      try {
        const reply = await fetch("/api/auth/username", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: asked, first, middle, last }), signal: stop.signal })
        const { state, ideas } = reply.ok ? ((await reply.json()) as UsernameAnswer) : { state: null, ideas: [] }
        setAnswer({ key, status: reply.ok ? (state ?? "idle") : "off", ideas })
      } catch {
        if (!stop.signal.aborted) setAnswer({ key, status: "off", ideas: [] })
      }
    }, 350)
    return () => (clearTimeout(wait), stop.abort())
  }, [nothing, key, asked, first, middle, last])
  const ideas = nothing ? [] : answer.ideas
  const username = typed ?? current ?? ideas[0] ?? ""
  const status: Status = nothing ? "idle" : answer.key !== key ? "checking" : asked ? answer.status : !current && ideas[0] && typed === null ? "free" : answer.status
  return { username, status, refused: ["taken", "reserved", "invalid"].includes(status), ideas: ideas.filter((i) => i !== username && i !== current), setUsername: setTyped }
}

/** What the check found, and free usernames to choose with a click. */
export function UsernameStatus({ status, ideas, onPick }: { status: Status; ideas: string[]; onPick: (username: string) => void }) {
  const tr = useTr()
  const trouble = status === "taken" || status === "reserved" || status === "invalid"
  return (
    <div className="space-y-2">
      <p role="status" className={cn("flex min-h-4 items-center gap-1.5 text-xs", trouble ? "text-red-700" : status === "free" ? "text-emerald-800" : "text-stone-600")}>
        {status === "checking" && <><Loader2 className="size-3.5 animate-spin" aria-hidden />{tr("Checking…")}</>}
        {status === "free" && <><Check className="size-3.5" aria-hidden />{tr("This username is free.")}</>}
        {trouble && tr(USERNAME_TROUBLE[status])}
        {status === "off" && tr("We'll check this username when you save.")}
      </p>
      {ideas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-700">
          <span>{tr("Free for your name:")}</span>
          {ideas.map((idea) => (
            <button key={idea} type="button" onClick={() => onPick(idea)} className="min-h-9 rounded-full border border-amber-300 bg-white px-3 font-medium text-stone-900 outline-none hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-500">
              {idea}
            </button>
          ))}
        </div>
      )}
      {trouble && !ideas.length && <p className="text-xs text-stone-700">{tr("Add your middle name for more suggestions, or type another username.")}</p>}
    </div>
  )
}
