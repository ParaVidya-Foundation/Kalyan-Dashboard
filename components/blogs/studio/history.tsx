"use client"

import { useEffect, useState } from "react"
import { Btn, Problem, When } from "@/components/research/library/kit"
import { history, revision } from "@/lib/blogs/actions"
import type { DeskName } from "@/lib/blogs/desks"
import type { Revision, RevisionLine } from "@/lib/blogs/types"
import { ArticleBody } from "../article-body"
import { Dialog } from "../dialog"

const KIND = { auto: "Saved automatically", saved: "Saved", submitted: "Sent for review", published: "Published", admin: "Changed by an editor" } as const

/** Earlier states of the text. Bringing one back is an ordinary change: what is there now stays in the list. */
export function History({ id, desk = "blog", onClose, onRestore }: { id: string; desk?: DeskName; onClose: () => void; onRestore?: (r: Revision) => void }) {
  const [lines, setLines] = useState<RevisionLine[] | null>(null)
  const [shown, setShown] = useState<Revision | null>(null)
  const [error, setError] = useState<{ message: string } | null>(null)
  useEffect(() => {
    void history(id, desk).then((r) => (r.ok ? setLines(r.data as RevisionLine[]) : setError(r)), () => setError({ message: "Couldn't reach the server. Please try again." }))
  }, [id, desk])
  const show = async (no: number) => {
    const r = await revision(id, no, desk).catch(() => null)
    if (r?.ok && r.data) setShown(r.data as Revision)
    else setError({ message: "This version can't be shown." })
  }
  return (
    <Dialog title="Earlier versions" wide onClose={onClose}>
      <Problem error={error} />
      {shown ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Btn tone="plain" onClick={() => setShown(null)}>Back to the list</Btn>
            {onRestore && <Btn onClick={() => (onRestore(shown), onClose())}>Use this version</Btn>}
            <p className="text-sm text-stone-600"><When at={shown.at} time /></p>
          </div>
          <div className="max-h-[60dvh] overflow-y-auto rounded-xl border border-stone-200 p-5" tabIndex={0} role="region" aria-label="Text of this version">
            <p className="font-playfair text-3xl font-semibold">{shown.title || "Untitled"}</p>
            {shown.subtitle && <p className="mt-2 text-lg text-stone-600">{shown.subtitle}</p>}
            <ArticleBody doc={shown.content} pictures={shown.pictures} className="mt-6" />
          </div>
        </>
      ) : lines?.length ? (
        <ul className="max-h-[60dvh] divide-y divide-stone-200 overflow-y-auto">
          {lines.map((l) => (
            <li key={l.no} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-stone-900">{KIND[l.kind]} · <When at={l.at} time /></p>
                <p className="truncate text-stone-600">{l.summary || l.title || "Untitled"}</p>
              </div>
              <Btn tone="plain" onClick={() => void show(l.no)}>Look at it</Btn>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-stone-600">{lines ? "Earlier versions appear here once you have worked on the article for a while, or saved it yourself." : error ? "" : "Loading…"}</p>
      )}
    </Dialog>
  )
}
