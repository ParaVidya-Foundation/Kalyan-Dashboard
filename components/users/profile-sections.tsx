"use client"

import Link from "next/link"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, ShieldCheck } from "lucide-react"
import { Panel, SaveBar, useFocusFirstError } from "@/components/account/parts"
import { Choice, ExperienceField, InterestsField } from "@/components/account/profile-fields"
import { useAuth } from "@/components/auth/auth-provider"
import { Field, FormMessage } from "@/components/auth/form-parts"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { updateAccountAction, type AccountResult } from "@/lib/account/actions"
import { PERSONAS, profileCompletion, type CompletionItem, type ProfileDetails } from "@/lib/account/details"
import { deleteBirthDataAction, saveDetailsAction } from "@/lib/account/profile-actions"
import { formatDay } from "@/lib/format-birth"
import type { Account } from "@/lib/server/account"
import { withdrawAccountCharts } from "@/lib/store"
import { Tx, useTr } from "@/lib/i18n"

const offline = (): AccountResult => ({ ok: false, message: "Couldn't reach the server. Please try again." })

/** Progress towards a complete profile, with a shortcut to each thing still missing. Hidden at 100%. */
export function Completion({ account, details, onPick }: { account: Account; details: ProfileDetails; onPick: (key: CompletionItem["key"]) => void }) {
  const tr = useTr()
  const { percent, items } = profileCompletion({
    name: account.name,
    avatarUrl: account.avatarUrl,
    bio: account.preferences.bio,
    details,
    hasBirth: !!account.charts?.some((c) => c.isSelf),
  })
  if (percent === 100) return null
  return (
    <section aria-labelledby="completion" className="rounded-3xl border border-yellow-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id="completion" className="font-playfair text-xl text-stone-900">
          {tr("Complete your profile")}
        </h2>
        <p className="text-sm tabular-nums text-stone-700">{percent}%</p>
      </div>
      <div role="progressbar" aria-label={tr("Profile completion")} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-2 overflow-hidden rounded-full bg-stone-200">
        <div className="h-full rounded-full bg-yellow-500 transition-[width] duration-700 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
      </div>
      <ul className="mt-4 flex flex-wrap gap-2">
        {items
          .filter((i) => !i.done)
          .map((i) => (
            <li key={i.key}>
              <button type="button" onClick={() => onPick(i.key)} className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm text-stone-800 transition-colors hover:border-amber-500 hover:bg-amber-50">
                {tr(i.label)}
              </button>
            </li>
          ))}
      </ul>
    </section>
  )
}

export function EditProfile({ account, details, onClose }: { account: Account; details: ProfileDetails; onClose: () => void }) {
  const tr = useTr()
  const router = useRouter()
  const { refresh } = useAuth()
  const [form, setForm] = useState({
    name: account.name ?? "",
    location: account.preferences.location,
    bio: account.preferences.bio,
    profession: details.profession,
    phone: details.phone,
  })
  const [persona, setPersona] = useState(details.persona)
  const [experience, setExperience] = useState(details.experience)
  const [interests, setInterests] = useState(details.interests)
  const [result, setResult] = useState<AccountResult | null>(null)
  const [pending, start] = useTransition()
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const errors = result?.fieldErrors
  useFocusFirstError(result)

  const submit = () =>
    start(async () => {
      const { profession, phone, ...basics } = form
      let r = await saveDetailsAction({ profession, phone, persona, experience, interests }).catch(offline)
      if (r.ok) r = await updateAccountAction(basics).catch(offline)
      setResult(r)
      if (!r.ok) return
      await refresh()
      router.refresh()
      onClose()
    })

  return (
    <Panel eyebrow="Profile" title="Edit your details">
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" name="name" autoComplete="name" maxLength={80} autoFocus value={form.name} onChange={set("name")} error={errors?.name} />
          <Field label="Email" name="email" type="email" value={account.email ?? ""} readOnly className="bg-gray-50 text-gray-600" hint="Your sign-in email. It can't be changed here yet." />
          <Field label="Profession" name="profession" autoComplete="organization-title" maxLength={80} value={form.profession} onChange={set("profession")} error={errors?.profession} />
          <Field label="Phone (optional)" name="phone" type="tel" autoComplete="tel" maxLength={24} value={form.phone} onChange={set("phone")} error={errors?.phone} hint="Private. We don't call or message it." />
          <Field label="Location" name="location" maxLength={120} value={form.location} onChange={set("location")} error={errors?.location} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="bio">{tr("Bio")}</Label>
          <Textarea id="bio" rows={4} maxLength={500} className="bg-white" value={form.bio} onChange={set("bio")} aria-describedby="bio-left" />
          <p id="bio-left" className="text-xs text-stone-600">
            {tr(errors?.bio ?? `${500 - form.bio.length} characters left`)}
          </p>
        </div>
        <Choice legend="What brings you here?" name="persona" options={PERSONAS} value={persona} onChange={setPersona} />
        <ExperienceField value={experience} onChange={setExperience} />
        <InterestsField value={interests} onChange={setInterests} />
        <SaveBar pending={pending} result={errors ? null : result} label="Save profile" onCancel={onClose} />
      </form>
    </Panel>
  )
}

const PROMISES = ["Your birth details, phone and photo are shown only to you. Other users and Kalyan admins can't open them in the app.", "Birth details are stored only after you agree, and you can withdraw that here."]

export function PrivacyPanel({ account, details }: { account: Account; details: ProfileDetails }) {
  const tr = useTr()
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [result, setResult] = useState<AccountResult | null>(null)
  const [pending, start] = useTransition()
  const count = account.charts?.length ?? 0

  const remove = () =>
    start(async () => {
      const r = await deleteBirthDataAction().catch(offline)
      setResult(r)
      setConfirming(false)
      if (!r.ok) return
      await withdrawAccountCharts()
      router.refresh()
    })

  return (
    <Panel eyebrow="Privacy" title="Your birth data" icon={<ShieldCheck className="h-5 w-5 text-yellow-600" aria-hidden />}>
      <ul className="space-y-2.5 text-sm text-stone-700">
        {PROMISES.map((t) => (
          <li key={t} className="flex gap-2.5">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden />
            {tr(t)}
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-stone-600">
        {details.birthConsentAt ? tr("You agreed on {birthConsentAt}. {count} {value} stored.", { birthConsentAt: formatDay(details.birthConsentAt, account.preferences.timezone), count, value: count === 1 ? "chart is" : "charts are" }) : tr("No birth data is stored in your account.")}
      </p>
      {result && (
        <div className="mt-4">
          <FormMessage ok={result.ok}>{tr(result.message)}</FormMessage>
        </div>
      )}
      {details.birthConsentAt &&
        (confirming ? (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            <p>{tr("Delete every chart in your account and withdraw your agreement? This can't be undone. Kundlis kept only in this browser stay here.")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button onClick={remove} disabled={pending} className="rounded-full bg-red-600 text-white hover:bg-red-700">
                {pending ? tr("Deleting…") : tr("Delete all birth data")}
              </Button>
              <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending} className="rounded-full">
                {tr("Keep it")}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" onClick={() => setConfirming(true)} className="mt-4 rounded-full border-red-300 text-red-700 hover:bg-red-50">
            {tr("Delete all birth data…")}
          </Button>
        ))}
      <p className="mt-4 text-sm text-stone-600">
        <Tx k="Download your data or delete your account in {settings}." v={{ settings: <Link href="/settings/data" className="font-medium text-stone-900 underline underline-offset-2">{tr("Settings")}</Link> }} />
      </p>
    </Panel>
  )
}
