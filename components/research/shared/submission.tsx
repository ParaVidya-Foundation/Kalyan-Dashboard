import { Pill, Section, When } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { T, Tx } from "@/lib/i18n"
import { LICENCES, METHOD_FIELDS, RECOMMENDATIONS, RESEARCH_TYPES, STATUS, type Facets, type MethodField, type PaperStatus, type Submission } from "@/lib/research/types"

/** Parts of a submission that authors, reviewers and editors all see. The database leaves out what each may not. */

const STEPS = ["draft", "submitted", "screening", "review", "approved", "published"] as const
/** A paper can be approved without review, so that step counts as done only if the paper was in it. */
export function Progress({ status, events }: { status: PaperStatus; events: Submission["events"] }) {
  const reviewed = events.some((e) => e.to === "review")
  const at = STEPS.indexOf(status === "revision" ? "review" : (status as (typeof STEPS)[number]))
  if (at < 0) return null
  return (
    <>
      <span id="paper-steps" hidden><T>Steps</T></span>
      <ol className="flex flex-wrap gap-x-2 gap-y-3 text-sm" aria-labelledby="paper-steps">
        {STEPS.map((step, i) => {
          const skipped = step === "review" && i < at && !reviewed
          return <li key={step} aria-current={i === at ? "step" : undefined} className="flex items-center gap-2">
            <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${i < at && !skipped ? "bg-emerald-700 text-white" : i === at ? "bg-stone-900 text-white" : "bg-stone-200 text-stone-700"}`}>{i + 1}</span>
            <span className={i === at ? "font-semibold text-stone-900" : "text-stone-600"}><T>{i === at ? STATUS[status] : skipped ? "No review" : STATUS[step]}</T></span>
            {i < STEPS.length - 1 && <span className="hidden h-px w-6 bg-stone-300 sm:block" aria-hidden />}
          </li>
        })}
      </ol>
    </>
  )
}

const CONSENT = { pending: "Hasn't answered yet", confirmed: "Agreed", declined: "Doesn't agree" }
export function Summary({ s, facets }: { s: Submission; facets: Facets | null }) {
  const names = Object.fromEntries(facets?.categories.map((c) => [c.slug, c.name]) ?? [])
  const methods = Object.entries(METHOD_FIELDS).filter(([k]) => s.methodology[k as MethodField])
  const kinds = [s.type && RESEARCH_TYPES[s.type], ...s.categories.map((c) => names[c] ?? c), s.licence && LICENCES[s.licence].name].filter((x): x is string => !!x)
  const row = (label: string, value: React.ReactNode) => value && <div><dt className="text-sm font-semibold text-stone-900"><T>{label}</T></dt><dd className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-stone-800">{value}</dd></div>
  return (
    <Section title="Paper">
      <dl className="space-y-5">
        {row("Abstract", s.abstract)}
        <div>
          <dt className="text-sm font-semibold text-stone-900"><T>Authors</T></dt>
          <dd><ul className="mt-1 space-y-2 text-sm text-stone-800">
            {s.authors.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-2">
                <span>{[a.name, a.affiliation, a.email, a.orcid].filter(Boolean).join(", ")}</span>
                <Pill tone={a.consent === "confirmed" ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : a.consent === "declined" ? "bg-red-50 text-red-900 ring-red-200" : undefined}><T>{CONSENT[a.consent]}</T></Pill>
                {a.consentNote && <span className="text-stone-600">{a.consentNote}</span>}
              </li>
            ))}
          </ul></dd>
        </div>
        {row("Type, subject and licence", kinds.length > 0 && kinds.map((x, i) => <span key={x}>{i > 0 && ", "}<T>{x}</T></span>))}
        {row("Keywords", s.keywords.join(", "))}
        {methods.map(([k, f]) => <div key={k}>{row(f.label, s.methodology[k as MethodField])}</div>)}
        {row("Use of AI tools", s.aiUsed === null ? null : s.aiUsed ? s.aiStatement : <T>None, according to the authors</T>)}
        {row("Funding", s.funding)}
        {row("Competing interests", s.competingInterests)}
        {row("Rights holder", s.holder)}
        {s.references.length > 0 && (
          <div>
            <dt className="text-sm font-semibold text-stone-900"><T>References</T></dt>
            <dd><ol className="mt-1 list-decimal space-y-1 pl-6 text-sm text-stone-800">{s.references.map((r, i) => <li key={i} className="break-words">{r.text} {r.doi ? <a className={LINK} rel="noopener nofollow" href={`https://doi.org/${r.doi}`}>doi:{r.doi}</a> : r.url && <a className={LINK} rel="noopener nofollow" href={r.url}><T>Link</T></a>}</li>)}</ol></dd>
          </div>
        )}
      </dl>
    </Section>
  )
}

export function Reports({ reviews, children }: { reviews: Submission["reviews"]; children?: (id: string, status: string) => React.ReactNode }) {
  return (
    <ol className="space-y-5">
      {reviews.map((r, i) => (
        <li key={r.id ?? i} className="rounded-xl bg-stone-50 p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-stone-900">{r.reviewer ?? <T v={{ n: i + 1 }}>{"Reviewer {n}"}</T>}</span>
            {r.status && r.status !== "submitted" && <Pill><T>{r.status === "invited" ? "Invited" : r.status === "accepted" ? "Reviewing" : r.status === "declined" ? "Declined" : "Cancelled"}</T></Pill>}
            {r.recommendation && <Pill><T>{RECOMMENDATIONS[r.recommendation]}</T></Pill>}
            {r.dueOn && r.status !== "submitted" && <span className="text-stone-600"><Tx k="Due {date}" v={{ date: <When at={r.dueOn} /> }} /></span>}
            {r.submittedAt && <span className="text-stone-600"><Tx k="Sent {date}" v={{ date: <When at={r.submittedAt} /> }} /></span>}
          </div>
          {r.commentsAuthor && <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed text-stone-800">{r.commentsAuthor}</p>}
          {r.commentsEditor && <p className="mt-3 whitespace-pre-line break-words border-l-2 border-amber-300 pl-3 text-sm text-stone-800"><b><T>For the editors only:</T></b> {r.commentsEditor}</p>}
          {r.id && r.status && children?.(r.id, r.status)}
        </li>
      ))}
    </ol>
  )
}

const EVENT: Record<string, string> = {
  created: "Draft started", submitted: "Submitted", resubmitted: "Submitted again", withdrawn: "Withdrawn", edited: "Details changed", new_file: "New file", consent_given: "Co-author agreed", consent_declined: "Co-author didn't agree", consent_recorded: "Agreement recorded by the editors",
  reviewer_invited: "Reviewer invited", reviewer_accepted: "Reviewer accepted", reviewer_declined: "Reviewer declined", reviewer_removed: "Reviewer removed", reviewer_reported: "Report received", notice: "Notice added",
  screen: "Screening started", review: "Sent to review", revise: "Changes requested", reject: "Not accepted", reopen: "Opened again", approve: "Approved", publish: "Published", publish_direct: "Published directly", publish_version: "New version published", archive: "Archived", restore: "Restored", note: "Message",
}
export function Timeline({ events }: { events: Submission["events"] }) {
  if (!events.length) return <p className="text-sm text-stone-600"><T>Nothing yet.</T></p>
  return (
    <ol className="space-y-4 border-l border-stone-300 pl-5">
      {events.map((e, i) => (
        <li key={i} className="text-sm">
          <p className="font-medium text-stone-900"><T>{EVENT[e.kind] ?? e.kind.replaceAll("_", " ")}</T></p>
          <p className="text-stone-600">{e.actor ?? <T>{e.byStaff ? "Editors" : "Author"}</T>}, <When at={e.createdAt} time /></p>
          {e.message && <p className="mt-1 whitespace-pre-line break-words text-stone-800">{e.message}</p>}
          {e.internal && <p className="mt-1 whitespace-pre-line break-words border-l-2 border-amber-300 pl-3 text-stone-800"><b>Internal:</b> {e.internal}</p>}
        </li>
      ))}
    </ol>
  )
}
