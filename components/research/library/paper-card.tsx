"use client"

import Link from "next/link"
import { BadgeCheck } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { isSample } from "@/lib/research/samples"
import { paperHref, personHref, RESEARCH_TYPES, type PaperCard as Card } from "@/lib/research/types"
import { Pill, When } from "./kit"
import { CARD } from "./styles"

export function PeerReviewed() {
  const tr = useTr()
  return <Pill tone="bg-emerald-50 text-emerald-900 ring-emerald-200"><BadgeCheck aria-hidden />{tr("Peer reviewed")}</Pill>
}
export function Retracted() {
  const tr = useTr()
  return <Pill tone="bg-red-50 text-red-900 ring-red-200">{tr("Retracted")}</Pill>
}

export function PaperCard({ paper, page }: { paper: Card; page?: number }) {
  const tr = useTr()
  return (
    <article className={`${CARD} relative flex h-full flex-col p-5 transition-colors focus-within:border-amber-600 hover:border-amber-500 sm:p-6`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-amber-800">{tr(RESEARCH_TYPES[paper.type])}</span>
        {isSample(paper.slug) && <Pill>{tr("Example")}</Pill>}
        {paper.peerReviewed && <PeerReviewed />}
        {paper.retracted && <Retracted />}
      </div>
      <h3 className="mt-2 font-playfair text-xl font-semibold leading-snug text-stone-900">
        <Link href={page ? `${paperHref(paper.slug)}?page=${page}#read` : paperHref(paper.slug)} className="after:absolute after:inset-0 after:rounded-2xl focus:outline-none">{paper.title}</Link>
      </h3>
      {/* Authors with a profile lead to it; the links sit above the card's own link. */}
      <p className="mt-1.5 text-sm text-stone-700">
        {paper.authors.map((a, i) => <span key={i}>{i > 0 && ", "}{a.profile ? <Link href={personHref(a.profile)} className="relative z-10 underline-offset-4 hover:underline">{a.name}</Link> : a.name}</span>)}
      </p>
      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-stone-600">{paper.abstract}</p>
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-xs text-stone-600">
        <When at={paper.publishedAt} />
        <span>{paper.pages === 1 ? tr("1 page") : tr("{n} pages", { n: paper.pages })}</span>
        <span>{paper.reads === 1 ? tr("1 reader") : tr("{n} readers", { n: paper.reads })}</span>
      </div>
      {page && <p className="mt-3 text-xs font-semibold text-amber-800">{tr("Continue from page {n}", { n: page })}</p>}
    </article>
  )
}
