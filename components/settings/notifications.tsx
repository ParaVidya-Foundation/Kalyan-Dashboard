"use client"

import { useState } from "react"
import { change } from "@/lib/connect/actions"
import { TOPICS, type Topic } from "@/lib/connect/types"
import { LinkRow } from "./account"
import { entries, Group, PageTitle, Row, ToggleRow, useAutosave } from "./kit"

export function NotificationSettings({ muted }: { muted: Topic[] | null }) {
  const { save, state } = useAutosave()
  const [off, setOff] = useState(muted ?? [])
  const set = (topic: Topic, on: boolean) => {
    const next = on ? off.filter((t) => t !== topic) : [...off, topic]
    setOff(next)
    void save(() => change("mute", { p_muted: next }), () => setOff(off))
  }
  return (
    <>
      <PageTitle title="Notifications">What Kalyan tells you about, and where.</PageTitle>
      <Group title="In the app" desc="These appear under the bell at the top of every page." state={state}>
        {/* One at a time: the whole list is stored with each change. */}
        {muted ? entries(TOPICS).map(([k, label]) => <ToggleRow key={k} label={label} checked={!off.includes(k)} disabled={state.kind === "saving"} onChange={(on) => set(k, on)} />) : <Row label="Your choices can't be shown right now." desc="Please try again later." />}
        <Row label="Decisions about your papers, projects, checks and account" desc="These always arrive." />
        <LinkRow href="/notifications" label="Open your notifications" />
      </Group>
      <Group title="By email">
        <Row label="Account emails only" desc="Kalyan writes to you to confirm your address, reset your password or change your email. It sends no newsletters, reminders or offers." />
      </Group>
    </>
  )
}
