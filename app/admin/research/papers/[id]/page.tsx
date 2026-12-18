import Link from "next/link"
import { notFound } from "next/navigation"
import { Heading, Pill, Section, StatusPill } from "@/components/research/library/kit"
import { btn } from "@/components/research/library/styles"
import { AssignForm, ConsentRecord, DecisionPanel, NoticeForm, RemoveReviewer } from "@/components/research/desk/paper-desk"
import { FileManager } from "@/components/research/my/file-manager"
import { SubmissionForm } from "@/components/research/my/submission-form"
import { Progress, Reports, Summary, Timeline } from "@/components/research/shared/submission"
import { can, paperHref, type Facets, type Submission } from "@/lib/research/types"
import { asUser, getMe } from "@/lib/server/research/db"

export default async function DeskPaperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [s, me, facets] = await Promise.all([/^[0-9a-f-]{36}$/i.test(id) ? asUser<Submission | null>("research_submission", { p_id: id }) : null, getMe(), asUser<Facets>("research_facets")])
  if (!s || !me) notFound()
  const own = s.authors.some((a) => a.me)
  const update = s.status === "published" && s.currentVersion !== s.publishedVersion
  const edit = can(me, "research.edit") && !own
  const reviewers = edit && (s.status === "review" || update) ? await asUser<{ id: string; name: string; expertise: string[]; open: number }[]>("research_reviewer_list", { p_paper: id }) : []
  const pending = s.authors.filter((a) => a.consent !== "confirmed")
  const version = s.versions.find((v) => v.id === s.currentVersion)
  return (
    <>
      <Heading title={<>{s.title}</>} action={(s.status === "published" || s.status === "archived") && <Link href={paperHref(s.slug)} className={btn("plain")}>Open the public page</Link>}>
        <span className="flex flex-wrap gap-2"><StatusPill status={s.status} />{update && <Pill tone="bg-amber-50 text-amber-900 ring-amber-300">New version waiting</Pill>}{s.peerReviewed && <Pill>Peer reviewed</Pill>}{s.retracted && <Pill>Retracted</Pill>}</span>
      </Heading>
      <Progress status={s.status} events={s.events} />
      {own && <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">You are an author of this paper, so you can&apos;t screen, review or approve it. An administrator can publish their own paper directly; it then never carries the peer-review mark.</p>}
      {version && version.scan !== "clean" && <p className={`rounded-xl border px-4 py-3 text-sm ${version.scan === "infected" || s.requireScan ? "border-red-300 bg-red-50 text-red-950" : "border-amber-300 bg-amber-50 text-amber-950"}`}>{version.scan === "infected" ? "The malware scanner refused this file. It can't be published." : `The current PDF hasn't been scanned for malware. Readers can read its pages but not download it${s.requireScan ? ", and the settings ask for a scan before publication" : ""}.`}</p>}

      <DecisionPanel s={s} me={me} own={own} update={update} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Reviews">
          <p className="mb-4 text-sm text-stone-700">The peer-review mark needs {s.minReviewers} independent reports on this version, followed by an approval.</p>
          {s.reviews.length > 0 && <Reports reviews={s.reviews}>{(review, status) => edit && (status === "invited" || status === "accepted") && <RemoveReviewer id={review} />}</Reports>}
          {edit && (s.status === "review" || update) && <AssignForm paper={id} reviewers={reviewers} />}
          {edit && !(s.status === "review" || update) && s.reviews.length === 0 && <p className="text-sm text-stone-600">Send the paper to review to invite reviewers.</p>}
        </Section>
        <Section title="Co-authors">
          {pending.length ? <ul className="space-y-4">{pending.map((a) => <li key={a.id}><ConsentRecord author={a} canRecord={edit} /></li>)}</ul> : <p className="text-sm text-stone-700">Every author has agreed.</p>}
        </Section>
      </div>
      <Summary s={s} facets={facets} />
      <FileManager s={s} canUpload={edit && ["submitted", "screening", "review", "revision", "approved", "published"].includes(s.status)} canSupplement={edit && s.status !== "archived"} />
      {edit && !["archived", "rejected", "withdrawn"].includes(s.status) && me.profile && (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-stone-800">Edit the paper&apos;s details</summary>
          <div className="mt-4"><SubmissionForm submission={s} facets={facets} me={me.profile} /></div>
        </details>
      )}
      {edit && s.status === "published" && <NoticeForm paper={id} canRetract={can(me, "research.publish")} />}
      <Section title="History"><Timeline events={s.events} /></Section>
    </>
  )
}
