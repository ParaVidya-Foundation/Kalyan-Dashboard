import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Heading, Section, StatusPill } from "@/components/research/library/kit"
import { btn } from "@/components/research/library/styles"
import { FileManager } from "@/components/research/my/file-manager"
import { SubmissionForm } from "@/components/research/my/submission-form"
import { SubmitPanel, WithdrawPanel } from "@/components/research/my/submit-panel"
import { Progress, Reports, Summary, Timeline } from "@/components/research/shared/submission"
import { T } from "@/lib/i18n"
import { paperHref, type Facets, type Submission } from "@/lib/research/types"
import { asUser, getMe } from "@/lib/server/research/db"

export default async function SubmissionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [me, facets] = await Promise.all([getMe(), asUser<Facets>("research_facets")])
  if (!me?.profile) redirect("/research/my")
  if (id === "new")
    return (
      <>
        <Heading title="New paper"><T>Fill in what you have and save. Nobody else sees a draft.</T></Heading>
        <SubmissionForm submission={null} facets={facets} me={me.profile} />
      </>
    )
  const s = /^[0-9a-f-]{36}$/i.test(id) ? await asUser<Submission | null>("research_submission", { p_id: id }) : null
  if (!s || s.access !== "author") notFound()
  const editable = s.owner && (s.status === "draft" || s.status === "revision")
  const last = s.events.find((e) => e.byStaff && e.message)
  return (
    <>
      <Heading title={<>{s.title}</>} action={s.status === "published" && <Link href={paperHref(s.slug)} className={btn("plain")}><T>Open the published paper</T></Link>}><StatusPill status={s.status} /></Heading>
      <Progress status={s.status} events={s.events} />
      {s.status === "revision" && last && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950"><h2 className="font-semibold"><T>The editors ask for changes</T></h2><p className="mt-1 whitespace-pre-line">{last.message}</p></div>
      )}
      {s.reviews.length > 0 && <Section title="Reports"><Reports reviews={s.reviews} /></Section>}
      {editable ? <SubmissionForm key={s.status} submission={s} facets={facets} me={me.profile} /> : <Summary s={s} facets={facets} />}
      {s.owner && <FileManager s={s} canUpload={editable || s.status === "published"} canSupplement={editable} />}
      {editable && <SubmitPanel s={s} />}
      <Section title="History"><Timeline events={s.events} /></Section>
      {s.owner && ["draft", "submitted", "screening", "review", "revision", "approved"].includes(s.status) && <WithdrawPanel id={s.id} />}
    </>
  )
}
