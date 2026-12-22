"use client"

import { Tabs } from "@/components/research/library/tabs"
import { useTr } from "@/lib/i18n"

export function NetworkTabs() {
  const tr = useTr()
  return <Tabs label={tr("My network")} items={[["/network", tr("Followers")], ["/network/following", tr("Following")], ["/network/blocked", tr("Blocked")]]} />
}
export function ProfileTabs() {
  const tr = useTr()
  return <Tabs label={tr("Professional profile")} items={[["/account/professional", tr("Profile")], ["/account/professional/privacy", tr("Privacy")], ["/account/professional/preview", tr("Preview")], ["/account/professional/verification", tr("Checks")]]} />
}
