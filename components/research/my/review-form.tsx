"use client"

import { useState } from "react"
import { AreaField, Btn, Check, Problem, Section, SelectField, useChange } from "@/components/research/library/kit"
import { useTr } from "@/lib/i18n"
import { RECOMMENDATIONS, type ChangeInput, type ReviewTask } from "@/lib/research/types"

export function ReviewAnswer({ id }: { id: string }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const [clear, setClear] = useState(false)
  const answer = (p_accept: boolean) => void run("answerReview", { p_id: id, p_accept, p_no_conflict: clear }, { key: String(p_accept) })
  return (
    <Section title="Will you review this paper?">
      <p className="text-sm text-stone-700">{tr("The authors don't learn your name. Please treat the paper as confidential until it is published.")}</p>
      {/* What a reviewer declares stays in English until a translation of it has been reviewed. */}
      <div lang="en" className="my-3"><Check checked={clear} onChange={setClear}>I have no conflict of interest: I didn&apos;t work on this paper, and I have no close personal, financial or professional tie to its authors.</Check></div>
      <Problem error={error} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn busy={busy === "true"} disabled={!clear} onClick={() => answer(true)}>{tr("Accept")}</Btn>
        <Btn tone="plain" busy={busy === "false"} onClick={() => answer(false)}>{tr("Decline")}</Btn>
      </div>
    </Section>
  )
}

export function ReviewForm({ review: r }: { review: ReviewTask }) {
  const tr = useTr()
  const { run, busy, error } = useChange()
  const [p, setP] = useState({ recommendation: r.recommendation ?? "", commentsAuthor: r.commentsAuthor ?? "", commentsEditor: r.commentsEditor ?? "" })
  const sent = r.status === "submitted"
  type Report = ChangeInput<"sendReview">["p"]
  return (
    <Section title={sent ? "Your report" : "Write your report"}>
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), void run("sendReview", { p_id: r.id, p: p as Report }))}>
        <fieldset disabled={sent} className="space-y-5">
          <AreaField label="Comments for the authors" required minLength={100} maxLength={20000} rows={12} value={p.commentsAuthor} onChange={(commentsAuthor) => setP({ ...p, commentsAuthor })} hint="Is the question clear? Can the method be repeated? Do the data support the conclusions? At least 100 characters. Don't include your name." />
          <AreaField label="Comments for the editors only (optional)" maxLength={10000} rows={4} value={p.commentsEditor} onChange={(commentsEditor) => setP({ ...p, commentsEditor })} />
          <SelectField label="Recommendation" required value={p.recommendation} onChange={(recommendation) => setP({ ...p, recommendation })} options={[["", tr("Please choose")], ...Object.entries(RECOMMENDATIONS).map(([k, text]): [string, string] => [k, tr(text)])]} className="max-w-xs" />
        </fieldset>
        <Problem error={error} />
        {sent ? <p role="status" className="text-sm text-emerald-800">{tr("Sent. Thank you for your work.")}</p> : <><Btn type="submit" busy={!!busy}>{tr("Send your report")}</Btn><p className="text-xs text-stone-600">{tr("A report can't be changed after it is sent.")}</p></>}
      </form>
    </Section>
  )
}
