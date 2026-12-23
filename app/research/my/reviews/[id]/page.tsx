import { notFound } from "next/navigation"
import { Heading, Section, When } from "@/components/research/library/kit"
import { Reader } from "@/components/research/library/reader"
import { ReviewAnswer, ReviewForm } from "@/components/research/my/review-form"
import { Summary } from "@/components/research/shared/submission"
import { T, Tx } from "@/lib/i18n"
import type { Facets, ReviewTask, Submission } from "@/lib/research/types"
import { asUser } from "@/lib/server/research/db"

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const r = /^[0-9a-f-]{36}$/i.test(id) ? await asUser<ReviewTask | null>("research_review", { p_id: id }) : null
  if (!r) notFound()
  const open = r.status === "accepted" || r.status === "submitted"
  const [s, facets] = open ? await Promise.all([asUser<Submission | null>("research_submission", { p_id: r.paper }), asUser<Facets>("research_facets")]) : [null, null]
  return (
    <>
      <Heading title={<>{r.title}</>}>{r.dueOn && <Tx k="Report due {date}" v={{ date: <When at={r.dueOn} /> }} />}</Heading>
      {!open && <Section title="Abstract"><p className="whitespace-pre-line text-sm leading-relaxed text-stone-800">{r.abstract}</p><p className="mt-4 text-sm text-stone-700"><T v={{ names: r.authors.map((a) => [a.name, a.affiliation].filter(Boolean).join(", ")).join("; ") }}>{"Authors: {names}"}</T></p></Section>}
      {r.status === "invited" && <ReviewAnswer id={r.id} />}
      {r.status === "declined" && <p className="text-stone-700"><T>You declined this review. Thank you for answering.</T></p>}
      {open && (
        <>
          {s && <Summary s={s} facets={facets} />}
          <Reader paper={r.paper} version={r.version} pages={r.pages} title={r.title} path="" signedIn />
          <ReviewForm review={r} />
        </>
      )}
    </>
  )
}
