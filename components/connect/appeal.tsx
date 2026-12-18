"use client"

import { useState } from "react"
import { AreaField, Btn } from "@/components/research/library/kit"
import { useTr } from "@/lib/i18n"
import { Trouble, useConnect } from "./kit"

export function AppealForm() {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [text, setText] = useState("")
  return (
    <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), void run("appeal", { p_message: text }))}>
      <AreaField label="Why should we change this?" value={text} onChange={setText} required minLength={20} maxLength={3000} hint={tr("Our team will read it and answer you here.")} />
      <Trouble error={error} />
      <Btn type="submit" busy={!!busy}>{tr("Send appeal")}</Btn>
    </form>
  )
}
