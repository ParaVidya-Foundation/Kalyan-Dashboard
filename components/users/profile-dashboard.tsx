"use client"

import Link from "next/link"
import { useState } from "react"
import { Camera, Edit3, MapPin, Settings } from "lucide-react"
import { Panel, SignInPrompt } from "@/components/account/parts"
import { PhotoDialog } from "@/components/account/photo-dialog"
import { FormMessage } from "@/components/auth/form-parts"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { BirthSection } from "@/components/users/birth-section"
import { Completion, EditProfile, PrivacyPanel } from "@/components/users/profile-sections"
import { SavedCharts } from "@/components/users/saved-charts"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { EXPERIENCE_LEVELS, INTERESTS, PERSONAS, type CompletionItem } from "@/lib/account/details"
import { AYANAMSA_OPTIONS, CHART_STYLES } from "@/lib/account/preferences"
import { formatDay } from "@/lib/format-birth"
import type { Account } from "@/lib/server/account"
import { useTr } from "@/lib/i18n"

const ROLE_LABELS: Record<string, string> = { admin: "Admin", super_admin: "Super admin" }

export function ProfileDashboard({ account }: { account: Account | null }) {
  const tr = useTr()
  const [editing, setEditing] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)

  if (!account) {
    return (
      <DashboardShell title="Profile" description="Your details and saved kundlis.">
        <SignInPrompt next="/profile">{tr("Sign in to keep your name, birth details and charts in a private account. You can use every chart and calculation without one.")}</SignInPrompt>
      </DashboardShell>
    )
  }

  const { preferences: prefs, details } = account
  const name = account.name || account.email || "Your profile"
  const role = details && (details.profession || (details.persona && PERSONAS[details.persona]))
  // Only photos uploaded here can be removed here; one from a sign-in provider can be replaced.
  const ownPhoto = !!account.avatarUrl?.startsWith("/api/")

  const pick = (key: CompletionItem["key"]) => {
    if (key === "photo") setPhotoOpen(true)
    else if (key === "birth") document.getElementById("birth")?.scrollIntoView({ block: "center" })
    else setEditing(true)
  }

  return (
    <DashboardShell title="Profile" description="Your details and saved kundlis.">
      <section className="overflow-hidden rounded-3xl border border-yellow-100 bg-white shadow-sm">
        <div className="h-24 bg-[radial-gradient(80%_180%_at_20%_0%,#4a4580_0%,#1b1a38_70%)]" />
        <div className="px-5 pb-6 sm:px-7">
          <div className="-mt-12 flex flex-wrap items-end justify-between gap-4">
            <button
              type="button"
              onClick={() => setPhotoOpen(true)}
              disabled={!details}
              aria-label={account.avatarUrl ? tr("Change profile photo") : tr("Add a profile photo")}
              className="group relative rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-500"
            >
              <Avatar className="h-24 w-24 border-4 border-white bg-white">
                {account.avatarUrl && <AvatarImage src={account.avatarUrl} alt="" referrerPolicy="no-referrer" className="object-cover" />}
                <AvatarFallback className="bg-amber-100 font-playfair text-4xl text-amber-900">{name.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-yellow-500 p-2 text-gray-900 transition-colors group-hover:bg-yellow-400">
                <Camera className="h-4 w-4" aria-hidden />
              </span>
            </button>
            {!editing && details && (
              <Button variant="outline" className="rounded-full border-yellow-200 px-5" onClick={() => setEditing(true)}>
                <Edit3 className="h-4 w-4" aria-hidden />
                {tr("Edit profile")}
              </Button>
            )}
          </div>
          <h2 className="mt-4 break-words font-playfair text-3xl text-stone-900">{name}</h2>
          <p className="break-all text-sm text-stone-600">{account.email}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-stone-700">
            {role && <span>{tr(role)}</span>}
            {prefs.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden />
                {prefs.location}
              </span>
            )}
            <span className="text-stone-600">{tr("Member since {memberSince}", { memberSince: formatDay(account.memberSince, prefs.timezone) })}</span>
            {account.roles
              .filter((r) => ROLE_LABELS[r])
              .map((r) => (
                <span key={r} className="rounded-full bg-[#1b1a38] px-2.5 py-0.5 text-xs text-white">
                  {tr(ROLE_LABELS[r])}
                </span>
              ))}
          </div>
          {prefs.bio && <p className="mt-4 max-w-prose whitespace-pre-line break-words text-stone-700">{prefs.bio}</p>}
        </div>
      </section>

      {details && account.charts ? (
        <>
          {editing ? <EditProfile account={account} details={details} onClose={() => setEditing(false)} /> : <Completion account={account} details={details} onPick={pick} />}
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <BirthSection account={account} />
            <Panel eyebrow="About you" title="Interests and experience">
              <dl className="space-y-4 text-sm">
                <Item term="Here as" value={details.persona && PERSONAS[details.persona]} />
                <Item term="Experience" value={details.experience && EXPERIENCE_LEVELS[details.experience]} />
                <Item term="Interests" value={details.interests.map((i) => INTERESTS[i]).join(", ")} />
                <Item term="Phone" value={details.phone} empty="Not added (optional)" />
              </dl>
            </Panel>
          </div>
          <SavedCharts account={account} />
        </>
      ) : (
        <FormMessage ok={false}>{tr("Some of your profile couldn't be loaded. Nothing is lost: please refresh in a moment.")}</FormMessage>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel eyebrow="Preferences" title="Charts and notifications" icon={<Settings className="h-5 w-5 text-yellow-600" aria-hidden />}>
          <dl className="space-y-4 text-sm">
            <Item term="Chart style" value={CHART_STYLES[prefs.chartStyle]} />
            <Item term="Ayanamsa" value={AYANAMSA_OPTIONS[prefs.ayanamsa]} />
            <Item term="Planet names" value={prefs.locale === "hi" ? "हिंदी" : "English"} />
            <Item term="Email choices" value={[prefs.emailRituals && "Daily rituals", prefs.emailTests && "Test reminders", prefs.emailStore && "Store updates"].filter(Boolean).join(", ")} empty="All off" />
          </dl>
          <Button asChild variant="outline" className="mt-5 rounded-full border-yellow-200">
            <Link href="/settings">{tr("Change in Settings")}</Link>
          </Button>
        </Panel>
        {details && <PrivacyPanel account={account} details={details} />}
      </div>

      {details && <PhotoDialog open={photoOpen} onClose={() => setPhotoOpen(false)} hasPhoto={ownPhoto} />}
    </DashboardShell>
  )
}

function Item({ term, value, empty = "Not set" }: { term: string; value: string | null; empty?: string }) {
  const tr = useTr()
  return (
    <div className="flex justify-between gap-6">
      <dt className="shrink-0 text-stone-600">{tr(term)}</dt>
      <dd className={value ? "min-w-0 break-words text-right font-medium text-stone-900" : "text-right text-stone-600"}>{tr(value || empty)}</dd>
    </div>
  )
}
