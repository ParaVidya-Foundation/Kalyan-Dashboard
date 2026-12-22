"use client"

import { useRef, useState, type FormEvent } from "react"
import Image from "next/image"
import Link from "next/link"
import { useAuth } from "@/components/auth/auth-provider"
import { useRouter } from "next/navigation"
import { PhotoDialog } from "@/components/account/photo-dialog"
import { AreaField, Btn, Check, Section, SelectField, TextField } from "@/components/research/library/kit"
import { CARD, LINK } from "@/components/research/library/styles"
import { shareBirth } from "@/lib/connect/actions"
import { audienceOf, BIRTH_AUDIENCES, BIRTH_PARTS, BODIES, imageHref, KINDS, LANGUAGES, PROFILE_AUDIENCES, SECTIONS, SYSTEMS, USERNAME, type Audience, type BirthAudience, type BirthInput, type BirthPart, type Kind, type Me, type MyProfile, type ProfileInput, type SectionKey } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"
import { personHref } from "@/lib/research/types"
import { SITE_URL } from "@/lib/site"
import { AudienceField, Choices, Face, Rows, Trouble, useConnect } from "./kit"

const words = (text: string) => [...new Set(text.split(/[,;\n]/).map((w) => w.trim()).filter(Boolean))]
const kinds = (tr: (s: string) => string) => (Object.keys(KINDS) as Kind[]).map((k): [string, string] => [k, tr(KINDS[k])])
const inputOf = ({ slug: _s, cover: _c, restricted: _r, marks: _m, ...p }: MyProfile): ProfileInput => p

export function JoinForm({ name: known }: { name: string }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [name, setName] = useState(known)
  const [kind, setKind] = useState<Kind>("student")
  return (
    <form className={`${CARD} max-w-xl space-y-5 p-6 sm:p-8`} onSubmit={(e) => (e.preventDefault(), void run("join", { p_name: name, p_kind: kind }))}>
      <p className="text-stone-700">{tr("Your professional profile is separate from your account. Everyone can see it, with your name and photo, until you choose otherwise. Your birth details stay private unless you open them one by one.")}</p>
      <TextField label="Name" value={name} onChange={setName} required minLength={2} maxLength={100} autoComplete="name" />
      <SelectField label="I am a" value={kind} onChange={(k) => setKind(k as Kind)} options={kinds(tr)} />
      <Trouble error={error} />
      <Btn type="submit" busy={!!busy}>{tr("Create profile")}</Btn>
    </form>
  )
}

/** The username is the address of the profile. Old addresses keep leading here. */
export function Username({ slug }: { slug: string }) {
  const tr = useTr()
  const { refresh } = useAuth()
  const { run, busy, error } = useConnect()
  const [value, setValue] = useState(slug)
  const clean = value.trim().toLowerCase()
  const valid = clean.length >= 3 && clean.length <= 30 && USERNAME.test(clean)
  return (
    <Section title="Username">
      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Username" value={value} onChange={(v) => setValue(v.toLowerCase())} maxLength={30} autoComplete="username" className="min-w-48 flex-1"
          hint={tr("Your profile address is {name}. Use 3 to 30 letters, digits or single hyphens. You can change it 3 times a month.", { name: `${new URL(SITE_URL).host}/${clean || slug}` })} />
        <Btn tone="plain" busy={busy === "username"} disabled={!valid || clean === slug} onClick={() => void run("username", { p_slug: clean }, "username", (s) => (void refresh(), personHref(String(s))))}>{tr("Change username")}</Btn>
      </div>
      <Trouble error={error} />
    </Section>
  )
}

function SaveBar({ busy, saved, slug, error }: { busy: boolean; saved: boolean; slug: string; error: { message: string } | null }) {
  const tr = useTr()
  return (
    <div className="space-y-3">
      <Trouble error={error} />
      <div className="flex flex-wrap items-center gap-4">
        <Btn type="submit" busy={busy}>{tr("Save")}</Btn>
        {saved && <p role="status" className="text-sm text-emerald-800">{tr("Saved.")}</p>}
        <Link href={personHref(slug)} className={`${LINK} text-sm`}>{tr("View profile")}</Link>
      </div>
    </div>
  )
}

/** Photo and cover. The photo is the one of the account; whether others see it is set under Privacy. */
function Pictures({ me, profile: p }: { me: Me; profile: MyProfile }) {
  const tr = useTr()
  const router = useRouter()
  const file = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const send = async (init: RequestInit) => {
    setBusy(true)
    const problem = await fetch("/api/account/cover", init).then(
      async (r) => (r.ok ? null : (((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "Something went wrong. Please try again.")),
      () => "Couldn't reach the server. Please try again.",
    )
    setBusy(false)
    setError(problem)
    if (!problem) router.refresh()
  }
  return (
    <div className={`${CARD} overflow-hidden`}>
      <div className="relative aspect-[4/1] bg-gradient-to-r from-amber-100 via-stone-100 to-amber-50">{p.cover && <Image src={imageHref(p.slug, "cover", p.cover)} alt="" fill unoptimized className="object-cover" />}</div>
      <div className="flex flex-wrap items-center gap-3 p-5">
        <Face person={{ name: p.name, slug: p.slug, photo: me.photo }} size="size-16 text-xl" />
        <Btn tone="plain" onClick={() => setOpen(true)}>{tr("Change photo")}</Btn>
        <Btn tone="plain" busy={busy} onClick={() => file.current?.click()}>{tr("Change cover")}</Btn>
        {p.cover && <Btn tone="plain" disabled={busy} onClick={() => void send({ method: "DELETE" })}>{tr("Remove cover")}</Btn>}
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label={tr("Cover image")} onChange={(e) => {
          const image = e.target.files?.[0]
          e.target.value = ""
          if (image) void send({ method: "POST", body: image, headers: { "Content-Type": image.type } })
        }} />
        {audienceOf(p.privacy, "photo") === "private" && <p className="text-sm text-stone-600">{tr("Only you can see your photo now.")} <Link href="/account/professional/privacy" className={LINK}>{tr("Change this")}</Link></p>}
      </div>
      {error && <div className="px-5 pb-5"><Trouble error={{ message: error }} /></div>}
      <PhotoDialog open={open} onClose={() => setOpen(false)} hasPhoto={!!me.photo} />
    </div>
  )
}

const NO_ENTRY = { title: "", place: "", from: "", to: "" }
export function ProfileForm({ me, profile }: { me: Me; profile: MyProfile }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [p, setP] = useState(() => inputOf(profile))
  const [lists, setLists] = useState({ expertise: p.expertise.join(", "), interests: p.interests.join(", "), skills: p.skills.join(", ") })
  const [saved, setSaved] = useState(false)
  const set = (change: Partial<ProfileInput>) => (setP({ ...p, ...change }), setSaved(false))
  const list = (key: keyof typeof lists, label: string, hint: string) => <TextField label={label} value={lists[key]} onChange={(v) => (setLists({ ...lists, [key]: v }), setSaved(false))} hint={tr(hint)} />
  const save = async (e: FormEvent) => {
    e.preventDefault()
    // The privacy settings have a page of their own: send what is saved there now.
    const { audience, privacy, showMetrics, allowFollow } = profile
    setSaved((await run("profile", { p: { ...p, audience, privacy, showMetrics, allowFollow, expertise: words(lists.expertise), interests: words(lists.interests), skills: words(lists.skills) } })).ok)
  }
  const entries = (key: "education" | "experience", title: string, place: string, add: string) => (
    <Rows rows={p[key]} max={12} empty={NO_ENTRY} add={add} onChange={(rows) => set({ [key]: rows })}>
      {(row, change) => (
        <>
          <TextField label={title} value={row.title} onChange={(v) => change({ title: v })} maxLength={160} className="min-w-48 flex-1" />
          <TextField label={place} value={row.place ?? ""} onChange={(v) => change({ place: v })} maxLength={160} className="min-w-48 flex-1" />
          <TextField label="From" value={row.from ?? ""} onChange={(v) => change({ from: v })} maxLength={4} inputMode="numeric" className="w-20" />
          <TextField label="To" value={row.to ?? ""} onChange={(v) => change({ to: v })} maxLength={4} inputMode="numeric" className="w-20" />
        </>
      )}
    </Rows>
  )
  return (
    <form className="space-y-6" onSubmit={(e) => void save(e)}>
      <Pictures me={me} profile={profile} />
      <Username slug={profile.slug} />
      <Section title="About">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Name" value={p.name} onChange={(name) => set({ name })} required maxLength={100} hint={profile.marks.identity ? tr("A change removes the check mark until we have checked it again.") : undefined} />
          <SelectField label="I am a" value={p.kind} onChange={(k) => set({ kind: k as Kind })} options={kinds(tr)} />
          <TextField label="Headline" value={p.headline ?? ""} onChange={(headline) => set({ headline })} maxLength={160} className="sm:col-span-2" hint={tr("One line about what you do")} />
          <AreaField label="Biography" value={p.biography ?? ""} onChange={(biography) => set({ biography })} maxLength={4000} rows={6} className="sm:col-span-2" />
          <p className="text-sm text-stone-600 sm:col-span-2">{tr("Location is optional. Who sees it is set under Privacy.")}</p>
          <TextField label="City" value={p.city ?? ""} onChange={(city) => set({ city })} maxLength={80} autoComplete="address-level2" />
          <TextField label="State or region" value={p.region ?? ""} onChange={(region) => set({ region })} maxLength={80} autoComplete="address-level1" />
          <TextField label="Country" value={p.country ?? ""} onChange={(country) => set({ country })} maxLength={80} autoComplete="country-name" />
        </div>
      </Section>
      <Section title="Expertise">
        <div className="space-y-5">
          <Choices label="Astrology systems" options={SYSTEMS} value={p.systems} onChange={(systems) => set({ systems })} />
          <div className="grid gap-5 sm:grid-cols-2">
            {list("expertise", "Fields of expertise", "Up to 12, separated by commas")}
            {list("interests", "Research interests", "Up to 12, separated by commas")}
            {list("skills", "Skills", "Up to 20, separated by commas. People who follow each other with you can endorse them.")}
          </div>
          <Choices label="Languages" options={LANGUAGES} value={p.languages} onChange={(languages) => set({ languages })} />
        </div>
      </Section>
      <Section title="Experience">{entries("experience", "Role", "Organisation", "Add experience")}</Section>
      <Section title="Education">{entries("education", "Course or degree", "Institution", "Add education")}</Section>
      <Section title="Affiliations">
        <div className="space-y-5">
          <TextField label="Main affiliation" value={p.affiliation ?? ""} onChange={(affiliation) => set({ affiliation })} maxLength={200} hint={profile.marks.affiliation ? tr("A change removes the check mark until we have checked it again.") : undefined} />
          <Rows rows={p.affiliations} max={6} empty={{ name: "", role: "" }} add="Add affiliation" onChange={(affiliations) => set({ affiliations })}>
            {(row, change) => (
              <>
                <TextField label="Organisation" value={row.name} onChange={(name) => change({ name })} maxLength={160} className="min-w-48 flex-1" />
                <TextField label="Role" value={row.role ?? ""} onChange={(role) => change({ role })} maxLength={120} className="min-w-48 flex-1" />
              </>
            )}
          </Rows>
        </div>
      </Section>
      <Section title="Links">
        <div className="space-y-5">
          <TextField label="ORCID iD" value={p.orcid ?? ""} onChange={(orcid) => set({ orcid })} maxLength={60} placeholder="0000-0000-0000-0000" className="max-w-sm" />
          <Rows rows={p.links} max={6} empty={{ label: "", url: "" }} add="Add a link" onChange={(links) => set({ links })}>
            {(row, change) => (
              <>
                <TextField label="Label" value={row.label} onChange={(label) => change({ label })} maxLength={40} className="w-40" />
                <TextField label="Web address" type="url" value={row.url} onChange={(url) => change({ url })} maxLength={500} placeholder="https://" className="min-w-48 flex-1" />
              </>
            )}
          </Rows>
        </div>
      </Section>
      <SaveBar busy={!!busy} saved={saved} slug={profile.slug} error={error} />
    </form>
  )
}

export function PrivacyForm({ profile }: { profile: MyProfile }) {
  const tr = useTr()
  const { run, busy, error } = useConnect()
  const [p, setP] = useState(() => inputOf(profile))
  const [saved, setSaved] = useState(false)
  const set = (change: Partial<ProfileInput>) => (setP({ ...p, ...change }), setSaved(false))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const { audience, privacy, showMetrics, allowFollow } = p
    setSaved((await run("profile", { p: { ...inputOf(profile), audience, privacy, showMetrics, allowFollow } })).ok)
  }
  return (
    <form className="space-y-6" onSubmit={(e) => void save(e)}>
      <Section title="Who can see your profile">
        <AudienceField label="Profile" className="max-w-sm" choices={PROFILE_AUDIENCES} value={p.audience} onChange={(audience) => set({ audience })} />
        <p className="mt-3 max-w-prose text-sm text-stone-600">{tr("Your name on published papers and articles is always visible. What everyone can see may also be found and kept by search engines.")}</p>
        {p.audience !== "private" && (
          <details className="mt-5 border-t border-stone-200 pt-2">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-stone-900">{tr("Choose for each part")}</summary>
            <div className="grid gap-5 pt-2 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(SECTIONS) as SectionKey[]).map((k) => <AudienceField key={k} label={SECTIONS[k].label} atMost={p.audience} value={audienceOf(p.privacy, k)} onChange={(a) => set({ privacy: { ...p.privacy, [k]: a } })} />)}
            </div>
          </details>
        )}
      </Section>
      <Section title="Followers">
        <Check checked={p.allowFollow} onChange={(allowFollow) => set({ allowFollow })}>{tr("Members can follow me")}</Check>
        <Check checked={p.showMetrics} onChange={(showMetrics) => set({ showMetrics })}>{tr("Show how many readers and followers I have")}</Check>
        <p className="mt-2 max-w-prose text-sm text-stone-600">{tr("Anyone who may see your profile can follow it. What you show to \"My followers\" is therefore only a little more private than what you show to members.")}</p>
      </Section>
      <SaveBar busy={!!busy} saved={saved} slug={profile.slug} error={error} />
    </form>
  )
}

const CLOSED: BirthInput = { date: "private", time: "private", place: "private", chart: "private", placements: "private", show: [] }
export function BirthForm({ me, audience }: { me: Me; audience: Audience }) {
  // Birth details: everyone, followers or nobody, never wider than the profile itself.
  const tr = useTr()
  const { act, busy, error } = useConnect()
  const [b, setB] = useState<BirthInput>(() => (me.birth ? { ...CLOSED, ...Object.fromEntries((Object.keys(CLOSED) as (keyof BirthInput)[]).map((k) => [k, me.birth![k]])) } : CLOSED))
  const [saved, setSaved] = useState(false)
  const set = (change: Partial<BirthInput>) => (setB({ ...b, ...change }), setSaved(false))
  const save = async (input: BirthInput) => {
    setB(input)
    setSaved((await act("birth", () => shareBirth(input))).ok)
  }
  const shared = (Object.keys(BIRTH_PARTS) as BirthPart[]).some((k) => b[k] !== "private")
  if (!me.hasChart)
    return <Section title="Birth details"><p className="text-sm text-stone-700">{tr("Nothing is shared. To show a chart on your profile, first save your own birth details in your account.")} <Link href="/profile" className={LINK}>{tr("Profile")}</Link></p></Section>
  return (
    <Section title="Birth details">
      <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), void save(b))}>
        <p className="max-w-prose text-sm text-stone-700">{tr("Everything here is private until you choose otherwise. Each part has its own setting, and you can take it back at any time.")}</p>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {(Object.keys(BIRTH_PARTS) as BirthPart[]).map((k) => <AudienceField<BirthAudience> key={k} label={BIRTH_PARTS[k]} choices={BIRTH_AUDIENCES} atMost={audience} value={b[k]} onChange={(a) => set({ [k]: a })} />)}
        </div>
        {b.placements !== "private" && <Choices label="Placements to show" options={Object.fromEntries(BODIES.map((x) => [x, x])) as Record<(typeof BODIES)[number], string>} value={b.show} onChange={(show) => set({ show })} />}
        {(b.chart !== "private" || b.placements !== "private") && (
          <p className="max-w-prose rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">{tr("A chart shows signs only, but an astrologer can work out your date of birth and the approximate time from it. A few placements reveal much less.")}</p>
        )}
        {me.birth && !me.birth.current && (me.birth.chart !== "private" || me.birth.placements !== "private") && <p role="status" className="text-sm text-amber-900">{tr("Your birth details have changed, so the chart is hidden. Save again to show the new one.")}</p>}
        <Trouble error={error} />
        <div className="flex flex-wrap items-center gap-4">
          <Btn type="submit" busy={busy === "birth"}>{tr("Save")}</Btn>
          {shared && <Btn tone="danger" disabled={!!busy} onClick={() => void save(CLOSED)}>{tr("Make everything private")}</Btn>}
          {saved && <p role="status" className="text-sm text-emerald-800">{tr("Saved.")}</p>}
        </div>
      </form>
    </Section>
  )
}
