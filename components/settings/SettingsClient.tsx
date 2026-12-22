"use client"

import Link from "next/link"
import { useActionState, useState, useSyncExternalStore, useTransition, type ReactNode } from "react"
import { AlertTriangle, Bell, Database, Lock, Orbit, User } from "lucide-react"
import { Panel, SaveBar, SelectField, SignInPrompt, useSaveAccount } from "@/components/account/parts"
import { Field, FormMessage, PasswordField, SubmitButton } from "@/components/auth/form-parts"
import { Turnstile } from "@/components/auth/turnstile"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { deleteAccountAction, signOutOthersAction, type AccountResult } from "@/lib/account/actions"
import { setChartStyle } from "@/lib/i18n/store"
import { AYANAMSA_OPTIONS, CHART_LANGUAGES, CHART_STYLES, NODE_OPTIONS, type Preferences } from "@/lib/account/preferences"
import { DASHA_YEARS, type DashaYearId } from "@/lib/astro/dasha"
import type { Account } from "@/lib/server/account"
import { useKundliStore, useStoreHydrated } from "@/lib/store"
import { useLocale, useTr } from "@/lib/i18n"

const DASHA_YEAR_OPTIONS = Object.fromEntries((Object.keys(DASHA_YEARS) as DashaYearId[]).map((id) => [id, DASHA_YEARS[id].label]))
const ICON = "h-5 w-5 text-yellow-600"

export default function SettingsClient({ account }: { account: Account | null }) {
  const tr = useTr()
  return (
    <DashboardShell title="Settings" description="Your account, chart defaults, security and data.">
      {account ? (
        <div className="@container">
        <div className="grid items-start gap-6 @5xl:grid-cols-2 @5xl:[&>:last-child]:col-span-2">
          <AccountSection account={account} />
          <ChartSection prefs={account.preferences} />
          <EmailSection prefs={account.preferences} />
          <SecuritySection />
          <DataSection account={account} />
        </div>
        </div>
      ) : (
        <SignInPrompt next="/settings">{tr("Sign in to set your chart defaults, change your password, or download and delete your data.")}</SignInPrompt>
      )}
    </DashboardShell>
  )
}

/** Time zones this browser knows (Chrome still lists Kolkata by its old name); only the saved one while the server's HTML is being hydrated. */
let zoneCache: string[] | null = null
const browserZones = () => (zoneCache ??= typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone").map((z) => (z === "Asia/Calcutta" ? "Asia/Kolkata" : z)) : [])
const noZones: string[] = []
const neverChanges = () => () => {}

function AccountSection({ account }: { account: Account }) {
  const { save, pending, result } = useSaveAccount()
  const [name, setName] = useState(account.name ?? "")
  const [timezone, setTimezone] = useState(account.preferences.timezone)
  const zones = useSyncExternalStore(neverChanges, browserZones, () => noZones)
  const options = Object.fromEntries(Array.from(new Set([...zones, account.preferences.timezone])).sort().map((z) => [z, z.replaceAll("_", " ")]))
  return (
    <Panel eyebrow="Account" title="Your details" icon={<User className={ICON} aria-hidden />}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          save({ name, timezone })
        }}
      >
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
          <Field label="Full name" name="name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} error={result?.fieldErrors?.name} />
          <Field label="Email" name="email" type="email" value={account.email ?? ""} readOnly className="bg-gray-50 text-gray-600" hint="Your sign-in email. It can't be changed here yet." />
          <SelectField label="Time zone" value={timezone} options={options} onChange={setTimezone} hint="For dates on your profile. Charts always use the birth place's time zone." />
        </div>
        <SaveBar pending={pending} result={result?.fieldErrors?.name ? null : result} label="Save details" />
      </form>
    </Panel>
  )
}

function ChartSection({ prefs }: { prefs: Preferences }) {
  const tr = useTr()
  const english = useLocale() === "en"
  const { save, pending, result } = useSaveAccount()
  const [form, setForm] = useState({ chartStyle: prefs.chartStyle, locale: prefs.locale, ayanamsa: prefs.ayanamsa, nodeType: prefs.nodeType, dashaYear: prefs.dashaYear })
  const set = (key: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [key]: v }))
  return (
    <Panel eyebrow="Charts" title="Chart defaults" icon={<Orbit className={ICON} aria-hidden />}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setChartStyle(form.chartStyle === "auto" ? null : form.chartStyle)
          save(form)
        }}
      >
        <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
          <SelectField label="Chart style" value={form.chartStyle} options={CHART_STYLES} onChange={set("chartStyle")} />
          {english && <SelectField label="Planet names in charts" value={form.locale} options={CHART_LANGUAGES} onChange={set("locale")} />}
          <SelectField label="Ayanamsa" value={form.ayanamsa} options={AYANAMSA_OPTIONS} onChange={set("ayanamsa")} />
          <SelectField label="Rahu/Ketu" value={form.nodeType} options={NODE_OPTIONS} onChange={set("nodeType")} />
          <SelectField label="Dasha year" value={form.dashaYear} options={DASHA_YEAR_OPTIONS} onChange={set("dashaYear")} />
        </div>
        <p className="mt-4 text-xs text-gray-600">{tr("Style and planet names apply to every chart. Ayanamsa, Rahu/Ketu and dasha year apply to new kundlis; saved ones keep the settings they were made with.")}</p>
        <SaveBar pending={pending} result={result} label="Save chart defaults" />
      </form>
    </Panel>
  )
}

const EMAILS = [
  { key: "emailRituals", title: "Daily rituals", desc: "Transit-based reminders and remedies." },
  { key: "emailTests", title: "Test reminders", desc: "Continue your learning journey." },
  { key: "emailStore", title: "Store updates", desc: "Perfumes, posters, gems and offers." },
] as const

function EmailSection({ prefs }: { prefs: Preferences }) {
  const tr = useTr()
  const { save, pending, result } = useSaveAccount()
  const [form, setForm] = useState({ emailRituals: prefs.emailRituals, emailTests: prefs.emailTests, emailStore: prefs.emailStore })
  return (
    <Panel eyebrow="Notifications" title="Email choices" icon={<Bell className={ICON} aria-hidden />}>
      <p className="mb-4 text-sm text-gray-600">{tr("Kalyan doesn't send these emails yet. Your choices are saved for when it does.")}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save(form)
        }}
      >
        <div className="space-y-3">
          {EMAILS.map(({ key, title, desc }) => (
            <div key={key} className="flex items-center justify-between gap-4 rounded-2xl border border-yellow-100 bg-white p-4">
              <div>
                <p className="text-sm font-semibold text-gray-900">{tr(title)}</p>
                <p className="text-xs text-gray-600">{tr(desc)}</p>
              </div>
              <Switch checked={form[key]} onCheckedChange={(v) => setForm((f) => ({ ...f, [key]: v }))} aria-label={title} />
            </div>
          ))}
        </div>
        <SaveBar pending={pending} result={result} label="Save email choices" />
      </form>
    </Panel>
  )
}

function SecuritySection() {
  const tr = useTr()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<AccountResult | null>(null)
  const signOutOthers = () =>
    start(async () => setResult(await signOutOthersAction().catch((): AccountResult => ({ ok: false, message: "Couldn't reach the server. Please try again." }))))
  return (
    <Panel eyebrow="Security" title="Password and devices" icon={<Lock className={ICON} aria-hidden />}>
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
        <Card title="Password" desc="Changing it signs you out on your other devices.">
          <Button asChild variant="outline" className="rounded-full border-yellow-200">
            <Link href="/account/update-password">{tr("Change password")}</Link>
          </Button>
        </Card>
        <Card title="Two-step sign-in" desc="A code from an app on your phone, on top of your password.">
          <Button asChild variant="outline" className="rounded-full border-yellow-200">
            <Link href="/account/security">{tr("Two-step sign-in")}</Link>
          </Button>
        </Card>
        <Card title="Other devices" desc="Sign out everywhere except this browser.">
          <Button variant="outline" className="rounded-full border-yellow-200" disabled={pending} onClick={signOutOthers}>
            {pending ? tr("Signing out…") : tr("Sign out other devices")}
          </Button>
          {result && (
            <div className="mt-3">
              <FormMessage ok={result.ok}>{tr(result.message)}</FormMessage>
            </div>
          )}
        </Card>
      </div>
    </Panel>
  )
}

function DataSection({ account }: { account: Account }) {
  const tr = useTr()
  const ready = useStoreHydrated()
  const savedKundlis = useKundliStore((s) => s.savedCharts)
  const [confirming, setConfirming] = useState(false)

  const exportData = () => {
    const exportedAt = new Date().toISOString()
    const url = URL.createObjectURL(new Blob([JSON.stringify({ exportedAt, account, savedKundlis }, null, 2)], { type: "application/json" }))
    const a = document.createElement("a")
    a.href = url
    a.download = `kalyan-data-${exportedAt.slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <Panel eyebrow="Data" title="Your data" icon={<Database className={ICON} aria-hidden />}>
      <div className="grid items-start gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
        <Card title="Download my data" desc="Your account, settings, saved charts and the kundlis in this browser, as a JSON file. Your photo is not included.">
          <Button variant="outline" className="rounded-full border-yellow-200" disabled={!ready} onClick={exportData}>
            {tr("Download")}
          </Button>
        </Card>
        <Card title="Delete account" desc="Deletes your account, photo, birth details and saved charts for good. Kundlis you made in this browser stay here." danger>
          {confirming ? (
            <DeleteForm onCancel={() => setConfirming(false)} />
          ) : (
            <Button variant="outline" className="rounded-full border-red-300 text-red-700 hover:bg-red-100" onClick={() => setConfirming(true)}>
              {tr("Delete account…")}
            </Button>
          )}
        </Card>
      </div>
    </Panel>
  )
}

function DeleteForm({ onCancel }: { onCancel: () => void }) {
  const tr = useTr()
  const [state, action] = useActionState(deleteAccountAction, { ok: false })
  return (
    <form action={action} className="space-y-3" noValidate>
      <PasswordField label="Your password" name="password" autoComplete="current-password" error={state.fieldErrors?.password} />
      <Field label="Type DELETE to confirm" name="confirm" autoComplete="off" error={state.fieldErrors?.confirm} />
      <Turnstile resetKey={state} />
      <FormMessage ok={false}>{tr(state.message)}</FormMessage>
      <div className="[&_button]:bg-red-600 [&_button]:hover:bg-red-700">
        <SubmitButton pendingLabel="Deleting…">{tr("Delete my account permanently")}</SubmitButton>
      </div>
      <button type="button" onClick={onCancel} className="w-full text-center text-sm text-gray-600 hover:underline">
        {tr("Keep my account")}
      </button>
    </form>
  )
}

function Card({ title, desc, danger, children }: { title: string; desc: string; danger?: boolean; children: ReactNode }) {
  const tr = useTr()
  return (
    <div className={`rounded-2xl border p-4 ${danger ? "border-red-200 bg-red-50" : "border-yellow-100 bg-white"}`}>
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        {danger && <AlertTriangle className="h-4 w-4 text-red-600" aria-hidden />}
        {tr(title)}
      </p>
      <p className="mb-3 mt-1 text-xs text-gray-600">{tr(desc)}</p>
      {children}
    </div>
  )
}
