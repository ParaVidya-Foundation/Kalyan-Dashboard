"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AreaField, Btn, Problem, Section, StatusPill, TextField, useChange } from "@/components/research/library/kit"
import { useTr } from "@/lib/i18n"
import type { MyPost } from "@/lib/research/types"

export function PostForm({ post }: { post: MyPost | null }) {
  const tr = useTr()
  const router = useRouter()
  const { run, busy, error } = useChange()
  const [p, setP] = useState({ title: post?.title ?? "", summary: post?.summary ?? "", body: post?.body ?? "" })
  const open = !post || post.status === "draft" || post.status === "rejected"
  const save = async (p_submit: boolean) => {
    const result = await run("post", { p_id: post?.id ?? null, p, p_submit }, { key: String(p_submit) })
    if (result.ok) router.push(p_submit ? "/research/my" : `/research/my/posts/${result.data}`)
  }
  return (
    <form className="space-y-6" onSubmit={(e) => (e.preventDefault(), void save(false))}>
      {post && <div className="flex items-center gap-3"><StatusPill status={post.status} />{post.staffNote && <p className="text-sm text-stone-800">{tr("Editors: {rawNote}", { rawNote: post.staffNote })}</p>}</div>}
      <fieldset disabled={!open} className="space-y-6">
        <Section title="Text">
          <div className="space-y-5">
            <TextField label="Title" value={p.title} onChange={(title) => setP({ ...p, title })} required minLength={3} maxLength={200} />
            <AreaField label="Summary" value={p.summary} onChange={(summary) => setP({ ...p, summary })} maxLength={400} rows={2} hint="One or two sentences for lists and search engines" />
            <AreaField label="Article" value={p.body} onChange={(body) => setP({ ...p, body })} maxLength={20000} rows={20} hint="Markdown works: ## heading, **bold**, - list, [text](https://…). Pictures and HTML are left out." />
          </div>
        </Section>
        <Problem error={error} />
        {open && (
          <div className="flex flex-wrap gap-3">
            <Btn type="submit" tone="plain" busy={busy === "false"}>{tr("Save draft")}</Btn>
            <Btn busy={busy === "true"} onClick={() => void save(true)}>{tr("Send to the editors")}</Btn>
          </div>
        )}
      </fieldset>
    </form>
  )
}
