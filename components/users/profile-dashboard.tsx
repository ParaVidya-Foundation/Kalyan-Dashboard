"use client"

import Image from "next/image"
import Link from "next/link"
import { useState, type ReactNode } from "react"
import { Camera, ChevronRight, FolderOpen, Link2, Orbit, ShieldCheck, UserRound } from "lucide-react"
import { SignInPrompt } from "@/components/account/parts"
import { PhotoDialog } from "@/components/account/photo-dialog"
import { FormMessage } from "@/components/auth/form-parts"
import { LocationTag } from "@/components/connect/kit"
import { ViewTabs, type ViewTab } from "@/components/connect/view-tabs"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { BirthSection } from "@/components/users/birth-section"
import { EditProfile, PrivacyPanel } from "@/components/users/profile-sections"
import { SavedCharts } from "@/components/users/saved-charts"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { EXPERIENCE_LEVELS, INTERESTS, PERSONAS } from "@/lib/account/details"
import { AUDIENCES, imageHref, LANGUAGES, SYSTEMS, type Person } from "@/lib/connect/types"
import { formatDay } from "@/lib/format-birth"
import { useTr } from "@/lib/i18n"
import type { Account } from "@/lib/server/account"

type SocialCounts = { followers: number | null; following: number | null }
const BUTTON = "inline-flex min-h-9 items-center justify-center rounded-lg bg-stone-100 px-4 text-sm font-semibold text-stone-900 outline-none transition-colors hover:bg-stone-200 focus-visible:ring-2 focus-visible:ring-amber-600"

export function ProfileDashboard({ account, socialCounts, person, sections }: { account: Account | null; socialCounts: SocialCounts; person: Person | null; sections: ViewTab[] }) {
  const tr = useTr()
  const [editing, setEditing] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)

  if (!account)
    return (
      <DashboardShell>
        <div data-plain data-own-profile>
          <SignInPrompt next="/profile">{tr("Sign in to keep your name, birth details and charts in a private account. You can use every chart and calculation without one.")}</SignInPrompt>
        </div>
      </DashboardShell>
    )

  const { details, preferences } = account
  const name = account.name || account.email || tr("Your profile")
  const place = [person?.city, person?.region, person?.country].filter(Boolean).join(", ") || preferences.location
  const list = (items: string[]) => items.map((x) => tr(x)).join(", ")
  const edit = details ? () => setEditing(true) : undefined
  const stats: [string, number | null, string | null][] = [
    ["papers", person?.papers ?? 0, "/research/my"],
    ["followers", socialCounts.followers, "/network/followers"],
    ["following", socialCounts.following, "/network/following"],
  ]

  if (editing && details)
    return (
      <DashboardShell>
        <div data-plain data-own-profile className="mx-auto max-w-2xl"><EditProfile account={account} details={details} onClose={() => setEditing(false)} /></div>
      </DashboardShell>
    )

  return (
    <DashboardShell>
      <div data-plain data-own-profile className="mx-auto max-w-7xl space-y-8 text-stone-900">
        <p className="text-sm text-stone-600">
          {!person ? tr("Only you can see this page.") : person.restricted ? tr("Your profile is restricted: nobody else can see it.") : <>{tr("Visible to:")} <b>{tr(AUDIENCES[person.audience ?? "private"])}</b></>}{" "}
          <Link href={person?.restricted ? "/account/appeal" : person ? "/settings/privacy" : "/account/professional"} className="font-medium text-amber-800 hover:underline">{person?.restricted ? tr("Read why, or appeal") : person ? tr("Change this") : tr("Create your public profile")}</Link>
        </p>
        {person?.cover && <div className="relative aspect-[4/1] overflow-hidden rounded-2xl"><Image src={imageHref(person.slug, "cover", person.cover)} alt="" fill unoptimized priority className="object-cover" /></div>}
        <header className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-5 sm:gap-x-14">
          <div className="sm:row-span-3 sm:px-6">
            <button
              type="button"
              onClick={() => setPhotoOpen(true)}
              disabled={!details}
              aria-label={account.avatarUrl ? tr("Change profile photo") : tr("Add a profile photo")}
              className="group relative block size-20 rounded-full outline-none ring-1 ring-stone-200 focus-visible:ring-2 focus-visible:ring-amber-600 sm:size-36"
            >
              <Avatar className="size-full">
                {account.avatarUrl && <AvatarImage src={account.avatarUrl} alt={tr("Profile photo of {name}", { name })} referrerPolicy="no-referrer" className="object-cover" />}
                <AvatarFallback className="bg-amber-50 text-3xl font-semibold text-amber-900 sm:text-6xl">{name.trim().charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              {details && <span className="absolute bottom-0 right-0 grid size-7 place-items-center rounded-full border border-stone-200 bg-white text-stone-700 sm:bottom-1 sm:right-1 sm:size-9"><Camera className="size-4" aria-hidden /></span>}
            </button>
          </div>
          <div className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-5">
            <div className="min-w-0"><h1 className="break-words text-xl font-semibold tracking-tight sm:text-2xl">{name}</h1>{account.username && <p className="break-all text-sm text-stone-600">@{account.username}</p>}</div>
            <div className="flex flex-wrap gap-2">
              {edit && <button type="button" onClick={edit} className={BUTTON}>{tr("Edit profile")}</button>}
              <Link href="/account/professional" className={BUTTON}>{tr("Professional profile")}</Link>
              <Link href="/blogs/write" className={BUTTON}>{tr("Write a Blog")}</Link>
              {person && <Link href="/account/professional/preview" className={BUTTON}>{tr("Preview")}</Link>}
            </div>
          </div>
          <ul className="col-span-2 flex justify-around border-y border-stone-200 py-3 text-center text-stone-700 sm:col-span-1 sm:col-start-2 sm:justify-start sm:gap-10 sm:border-0 sm:py-0 sm:text-left">
            {stats.map(([label, n, href]) => (
              <li key={label}>
                <Link href={href!} className="rounded-sm outline-none hover:text-stone-500 focus-visible:ring-2 focus-visible:ring-amber-600 max-sm:flex max-sm:flex-col max-sm:text-sm">
                  <b className="font-semibold tabular-nums text-stone-900">{n ?? "–"}</b> {tr(label)}
                </Link>
              </li>
            ))}
          </ul>
          <div className="col-span-2 min-w-0 space-y-1.5 leading-relaxed text-stone-800 sm:col-span-1 sm:col-start-2">
            {(person?.headline || details?.profession) && <p className="font-semibold text-stone-900">{person?.headline || details?.profession}</p>}
            {person?.biography || preferences.bio ? (
              <p className="max-w-prose whitespace-pre-line break-words">{person?.biography || preferences.bio}</p>
            ) : (
              edit && <button type="button" onClick={edit} className="text-left text-stone-500 hover:text-stone-900">{tr("Add a bio to tell people about yourself.")}</button>
            )}
            {place ? <LocationTag>{place}</LocationTag> : <Link href="/account/professional" className="block w-fit rounded-full hover:opacity-80"><LocationTag>{`${tr("Location")}: ${tr("Add")}`}</LocationTag></Link>}
            {!!person?.links.length && <p className="flex flex-wrap items-center gap-x-3 text-sm"><Link2 className="size-4 shrink-0 text-stone-600" aria-hidden />{person.links.map((l) => <a key={l.url} href={l.url} rel="nofollow ugc noopener" className="break-words font-medium text-amber-800 hover:underline">{l.label}</a>)}</p>}
          </div>
        </header>

        {(!details || !account.charts) && <FormMessage ok={false}>{tr("Some of your profile couldn't be loaded. Nothing is lost: please refresh in a moment.")}</FormMessage>}

        {details && (
          <ViewTabs
            label="Your profile"
            tabs={[
              ...sections,
              {
                id: "about", label: "About", icon: <UserRound aria-hidden />, panel: (
                  <div className="grid items-start gap-x-14 gap-y-10 xl:grid-cols-2">
                    <Group title="Personal">
                      <Row label="Name" value={account.name} onEdit={edit} />
                      {account.username && <Row label="Username" value={`@${account.username}`} href="/account/professional" />}
                      <Row label="Email" value={account.email} />
                      <Row label="Phone" value={details.phone} onEdit={edit} note="Only you can see this" />
                      <Row label="Location" value={preferences.location} onEdit={edit} />
                      <Row label="Profession" value={details.profession} onEdit={edit} />
                      <Row label="Member since" value={formatDay(account.memberSince, preferences.timezone)} />
                    </Group>
                    <Group title="Astrology">
                      <Row label="What brings you here?" value={details.persona && tr(PERSONAS[details.persona])} onEdit={edit} />
                      <Row label="Experience" value={details.experience && tr(EXPERIENCE_LEVELS[details.experience])} onEdit={edit} />
                      <Row label="Interests" value={list(details.interests.map((k) => INTERESTS[k]))} onEdit={edit} />
                    </Group>
                    <Group title="What others see" href="/account/professional">
                      <Row label="Headline" value={person?.headline} href="/account/professional" />
                      <Row label="Affiliation" value={person?.affiliation} href="/account/professional" />
                      <Row label="Astrology systems" value={person && list(person.systems.map((k) => SYSTEMS[k]))} href="/account/professional" />
                      <Row label="Expertise" value={person?.expertise.join(", ")} href="/account/professional" />
                      <Row label="Languages" value={person?.languages.map((k) => LANGUAGES[k]).join(", ")} href="/account/professional" />
                    </Group>
                  </div>
                ),
              },
              ...(account.charts
                ? [
                    { id: "birth", label: "Your chart", icon: <Orbit aria-hidden />, panel: <BirthSection account={account} /> },
                    { id: "kundlis", label: "Kundlis", icon: <FolderOpen aria-hidden />, panel: <SavedCharts account={account} /> },
                    { id: "privacy", label: "Privacy", icon: <ShieldCheck aria-hidden />, panel: <PrivacyPanel account={account} details={details} /> },
                  ]
                : []),
            ]}
          />
        )}
        {details && <PhotoDialog open={photoOpen} onClose={() => setPhotoOpen(false)} hasPhoto={!!account.avatarUrl?.startsWith("/api/")} />}
      </div>
    </DashboardShell>
  )
}

function Group({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
  const tr = useTr()
  return (
    <section>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">{tr(title)}</h2>
        {href && <Link href={href} className="text-sm font-medium text-amber-800 hover:underline">{tr("Edit")}</Link>}
      </div>
      <dl className="mt-2 divide-y divide-stone-200">{children}</dl>
    </section>
  )
}

/** One fact. The whole line opens the form that changes it. */
function Row({ label, value, note, onEdit, href }: { label: string; value?: string | null; note?: string; onEdit?: () => void; href?: string }) {
  const tr = useTr()
  const cover = "absolute inset-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
  const name = `${tr("Edit")}: ${tr(label)}`
  return (
    <div className="group relative grid items-center gap-x-6 py-3.5 pr-8 sm:grid-cols-[12rem_minmax(0,1fr)]">
      <dt className="text-sm text-stone-500">{tr(label)}</dt>
      <dd className="min-w-0 break-words">
        {value || <span className="text-amber-800">{tr("Add")}</span>}
        {note && <span className="block text-xs text-stone-500">{tr(note)}</span>}
        {onEdit ? <button type="button" onClick={onEdit} aria-label={name} className={cover} /> : href && <Link href={href} aria-label={name} className={cover} />}
      </dd>
      {(onEdit || href) && <ChevronRight className="absolute right-1 top-1/2 size-4 -translate-y-1/2 text-stone-400 transition-transform group-hover:translate-x-0.5" aria-hidden />}
    </div>
  )
}
