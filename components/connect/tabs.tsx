"use client"

import { Tabs } from "@/components/research/library/tabs"
import { useTr } from "@/lib/i18n"

export function NetworkTabs({ requests }: { requests: number }) {
  const tr = useTr()
  return (
    <Tabs
      label={tr("My network")}
      items={[
        ["/network", tr("Connections")], ["/network/requests", requests ? `${tr("Requests")} (${requests})` : tr("Requests")], ["/network/sent", tr("Sent")],
        ["/network/followers", tr("Followers")], ["/network/following", tr("Following")],
      ]}
    />
  )
}
export function ProfileTabs() {
  const tr = useTr()
  return <Tabs label={tr("Professional profile")} items={[["/account/professional", tr("Profile")], ["/account/professional/privacy", tr("Privacy")], ["/account/professional/verification", tr("Checks")]]} />
}
