"use client"

import { useState } from "react"
import { RANK } from "@/components/connect/kit"
import { BirthForm } from "@/components/connect/editor"
import { savePrivacyAction, type PrivacyUpdate } from "@/lib/account/settings-actions"
import { AUDIENCES, audienceOf, PROFILE_AUDIENCES, SECTIONS, type Audience, type Me, type MyProfile, type SectionKey } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { CookieChoicesButton } from "@/components/tracking/tracking"
import { LinkRow } from "./account"
import { entries, Group, PageTitle, SelectRow, ToggleRow, useAutosave } from "./kit"

export function PrivacySettings({ me, profile }: { me: Me; profile: MyProfile | null }) {
  return (
    <>
      <PageTitle title="Privacy">Who can see your profile, your birth details and your kundli.</PageTitle>
      {profile ? <ProfilePrivacy me={me} profile={profile} /> : (
        <Group title="Profile visibility" desc="You have no public profile, so nobody else sees anything about you.">
          <LinkRow href="/account/professional" label="Create your public profile" />
        </Group>
      )}
    </>
  )
}

function ProfilePrivacy({ me, profile }: { me: Me; profile: MyProfile }) {
  const tr = useTr()
  const { save, state } = useAutosave()
  const followers = useAutosave()
  const [p, setP] = useState({ audience: profile.audience, privacy: profile.privacy, showMetrics: profile.showMetrics ?? true, allowFollow: profile.allowFollow ?? true })
  /** Only the touched choice is sent, and only that one goes back if it can't be saved. */
  const set = (by: typeof save, next: PrivacyUpdate, back: PrivacyUpdate) => {
    const apply = (u: PrivacyUpdate) => setP((now) => ({ ...now, ...u, privacy: { ...now.privacy, ...u.privacy } }) as typeof now)
    apply(next)
    void by(() => savePrivacyAction(next), () => apply(back))
  }
  const open = entries<Audience>(AUDIENCES).filter(([k]) => RANK[k] >= RANK[p.audience])
  return (
    <>
      <Group title="Profile visibility" desc="Your name on published papers and articles is always visible. What everyone can see may also be found and kept by search engines." state={state}>
        <SelectRow label="Who can see your profile" value={p.audience} options={entries(PROFILE_AUDIENCES)} onChange={(audience) => set(save, { audience }, { audience: p.audience })} />
        {p.audience !== "private" && (
          <details>
            <summary className="flex min-h-14 cursor-pointer items-center px-4 py-4 text-sm font-medium text-stone-950 outline-none hover:bg-stone-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600 sm:px-6">{tr("Choose for each part")}</summary>
            <div className="divide-y divide-stone-100 border-t border-stone-100">
              {(Object.keys(SECTIONS) as SectionKey[]).map((k) => {
                const now = audienceOf(p.privacy, k)
                // A part can't be more open than the profile around it.
                return <SelectRow key={k} label={SECTIONS[k].label} value={RANK[now] >= RANK[p.audience] ? now : open[0][0]} options={open} onChange={(a) => set(save, { privacy: { [k]: a } }, { privacy: { [k]: now } })} />
              })}
            </div>
          </details>
        )}
        <LinkRow href="/account/professional/preview" label="See your profile as others do" />
      </Group>
      <Group title="Followers" desc={'Anyone who may see your profile can follow it. What you show to "My followers" is therefore only a little more private than what you show to members.'} state={followers.state}>
        <ToggleRow label="Members can follow me" checked={p.allowFollow} onChange={(allowFollow) => set(followers.save, { allowFollow }, { allowFollow: p.allowFollow })} />
        <ToggleRow label="Show how many readers and followers I have" checked={p.showMetrics} onChange={(showMetrics) => set(followers.save, { showMetrics }, { showMetrics: p.showMetrics })} />
        <LinkRow href="/network/blocked" label="Blocked people" desc="They can't follow you or see your profile." />
      </Group>
      <div className="[&_h2]:font-inter [&_h2]:text-base [&_section]:p-4 sm:[&_section]:p-6"><BirthForm key={p.audience} me={me} audience={p.audience} /></div>
      <CookieChoicesButton className="min-h-11 text-sm font-medium text-stone-700 underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-amber-600" />
    </>
  )
}
