"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Btn, Problem, SelectField, TextField } from "@/components/research/library/kit"
import { CARD } from "@/components/research/library/styles"
import { joinAuthors } from "@/lib/blogs/actions"
import { KINDS } from "@/lib/connect/types"

export function Join({ name: known }: { name: string | null }) {
  const router = useRouter()
  const [name, setName] = useState(known ?? "")
  const [kind, setKind] = useState("author")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; needs?: string } | null>(null)
  return (
    <form className={`${CARD} max-w-xl space-y-5 p-6`} onSubmit={async (e) => {
      e.preventDefault()
      setBusy(true)
      const result = await joinAuthors({ name, kind }).catch(() => ({ ok: false as const, message: "Couldn't reach the server. Please try again." }))
      setBusy(false)
      if (result.ok) router.refresh()
      else setError(result)
    }}>
      <p className="text-stone-700">Articles stand under a name. They link to your professional profile, which everyone can see until you choose otherwise in its privacy settings.</p>
      <TextField label="Your name, as readers should see it" value={name} required minLength={2} maxLength={100} onChange={setName} />
      <SelectField label="I am" value={kind} onChange={setKind} options={Object.entries(KINDS)} />
      <Problem error={error} />
      <Btn type="submit" busy={busy}>Start writing</Btn>
    </form>
  )
}
