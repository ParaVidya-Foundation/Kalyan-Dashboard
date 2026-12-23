"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Btn, Pill, Problem, When } from "@/components/research/library/kit"
import { btn, CARD, LINK } from "@/components/research/library/styles"
import { change } from "@/lib/blogs/actions"
import { DESKS, type DeskName } from "@/lib/blogs/desks"
import { EDITABLE, STATUS, type AuthorAction, type MineItem } from "@/lib/blogs/types"
import { cn } from "@/lib/utils"
import { Img } from "../article-body"
import { Dialog } from "../dialog"

const TONE: Record<string, string> = { published: "bg-emerald-50 text-emerald-900 ring-emerald-200", approved: "bg-emerald-50 text-emerald-900 ring-emerald-200", scheduled: "bg-sky-50 text-sky-900 ring-sky-200", submitted: "bg-sky-50 text-sky-900 ring-sky-200", review: "bg-sky-50 text-sky-900 ring-sky-200", revision: "bg-amber-50 text-amber-900 ring-amber-300", rejected: "bg-red-50 text-red-900 ring-red-200", unpublished: "bg-red-50 text-red-900 ring-red-200" }
export const BlogStatus = ({ status }: { status: MineItem["status"] }) => <Pill tone={TONE[status]}>{STATUS[status]}</Pill>

const ASK: Partial<Record<AuthorAction, [string, string]>> = {
  unpublish: ["Take it down", "Readers can't open the article any more. You keep the text and can publish it again."],
  archive: ["Archive", "The article is put away. Readers can't open it any more, and you can bring it back whenever you like."],
  delete: ["Move to the trash", "Readers can't open the article any more. You can restore it from the trash."],
  purge: ["Delete for good", "The text, its earlier versions and its pictures are erased. This can't be undone."],
}

export function MineRow({ item: a, desk = "blog" }: { item: MineItem; desk?: DeskName }) {
  const router = useRouter()
  const [ask, setAsk] = useState<AuthorAction | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ message: string } | null>(null)
  const run = async (action: AuthorAction) => {
    setBusy(action)
    setError(null)
    const result = await change(desk === "ai" ? "aiAct" : "act", { p_id: a.id, p_action: action }).catch(() => ({ ok: false as const, message: "Couldn't reach the server. Please try again." }))
    setBusy(null)
    setAsk(null)
    if (result.ok) router.refresh()
    else setError(result)
  }
  const live = a.live && Date.parse(a.live.at) <= Date.now()
  const act = (action: AuthorAction, label: string) => <button key={action} type="button" disabled={!!busy} onClick={() => (ASK[action] ? setAsk(action) : void run(action))} className="min-h-10 text-sm font-medium text-stone-700 underline-offset-4 hover:underline disabled:opacity-50">{label}</button>
  return (
    <li className={cn(CARD, "flex gap-4 p-4 sm:p-5")}>
      {a.cover ? <Img id={a.cover.id} size={a.cover} alt="" sizes="8rem" className="hidden aspect-[4/3] h-24 w-32 shrink-0 rounded-xl object-cover sm:block" /> : <div aria-hidden className="hidden aspect-[4/3] h-24 w-32 shrink-0 place-items-center rounded-xl bg-stone-100 font-playfair text-2xl text-stone-500 sm:grid">{(a.title || "?").charAt(0)}</div>}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2"><BlogStatus status={a.status} />{live && a.live!.version !== a.version && a.status === "published" && <Pill tone="bg-amber-50 text-amber-900 ring-amber-300">Unpublished changes</Pill>}{a.category && <span className="text-xs text-stone-600">{a.category}</span>}</div>
        <h2 className="break-words font-playfair text-lg font-semibold leading-snug text-stone-900">{a.deleted ? a.title || "Untitled" : <Link href={DESKS[desk].edit(a.id)} className="underline-offset-4 hover:underline">{a.title || "Untitled"}</Link>}</h2>
        <p className="text-sm text-stone-600">Edited <When at={a.updatedAt} time /> · {a.wordCount} words{a.author && ` · by ${a.author}`}{a.publishedAt && desk === "blog" ? ` · ${a.reads} ${a.reads === 1 ? "read" : "reads"}` : ""}{a.status === "scheduled" && a.scheduledAt && <> · goes online <When at={a.scheduledAt} time /></>}</p>
        <div className="flex flex-wrap gap-x-4">
          {a.deleted ? (
            a.ownDelete ? <>{act("restore", "Restore")}{act("purge", "Delete for good")}</> : <p className="text-sm text-stone-700">An administrator deleted this article.</p>
          ) : (
            <>
              <Link href={DESKS[desk].edit(a.id)} className={`${LINK} inline-flex min-h-10 items-center text-sm`}>{EDITABLE.includes(a.status) ? "Edit" : "Open"}</Link>
              {live && <Link href={DESKS[desk].article(a.live!.slug)} className={`${LINK} inline-flex min-h-10 items-center text-sm`}>Read</Link>}
              {["submitted", "review", "approved", "scheduled"].includes(a.status) && act("withdraw", "Take back")}
              {live && act("unpublish", "Take down")}
              {a.status === "archived" ? act("unarchive", "Take out of the archive") : act("archive", "Archive")}
              {act("delete", "Move to the trash")}
            </>
          )}
        </div>
        <Problem error={error} />
      </div>
      {ask && (
        <Dialog title={ASK[ask]![0]} onClose={() => setAsk(null)}>
          <p className="text-sm text-stone-700">“{a.title || "Untitled"}”. {ASK[ask]![1]}</p>
          <div className="flex justify-end gap-2"><Btn tone="plain" onClick={() => setAsk(null)}>Cancel</Btn><button type="button" disabled={!!busy} className={btn(ask === "archive" ? "primary" : "danger")} onClick={() => void run(ask)}>{ASK[ask]![0]}</button></div>
        </Dialog>
      )}
    </li>
  )
}
