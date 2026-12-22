"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Laptop, Smartphone } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { Btn } from "@/components/research/library/kit"
import { btn } from "@/components/research/library/styles"
import { signOutOthersAction, type AccountResult } from "@/lib/account/actions"
import { describeDevice, type DeviceSession } from "@/lib/account/devices"
import { endSessionAction } from "@/lib/account/settings-actions"
import { dateTime, useLocale, useTr } from "@/lib/i18n"
import { LinkRow } from "./account"
import { Dialog, Group, offline, Outcome, PageTitle, Row, Tag } from "./kit"

export function SecuritySettings({ hasPassword, twoStep, sessions, timezone }: { hasPassword: boolean; twoStep: boolean; sessions: DeviceSession[] | null; timezone: string }) {
  const tr = useTr()
  const router = useRouter()
  const { signOut } = useAuth()
  const [pending, start] = useTransition()
  const [result, setResult] = useState<AccountResult | null>(null)
  const [ending, setEnding] = useState<DeviceSession | "others" | null>(null)
  const others = sessions?.filter((s) => !s.current) ?? []
  const run = (work: () => Promise<AccountResult>) =>
    start(async () => {
      const r = await work().catch(offline)
      setResult(r)
      setEnding(null)
      if (r.ok) router.refresh()
    })
  return (
    <>
      <PageTitle title="Security">Keep your account yours, and see where it is open.</PageTitle>
      <Group title="Signing in">
        <Row label="Password" desc={hasPassword ? "Changing it signs you out on your other devices." : "You sign in without a password. You can add one, to sign in with your email address too."} badge={<Tag on={hasPassword}>{tr(hasPassword ? "Set" : "Not set")}</Tag>}>
          <Link href="/account/update-password" className={btn("plain")}>{tr(hasPassword ? "Change password" : "Add a password")}</Link>
        </Row>
        <Row label="Two-step sign-in" desc="A code from an app on your phone, on top of your password." badge={<Tag on={twoStep}>{tr(twoStep ? "On" : "Off")}</Tag>}>
          <Link href="/account/security?next=/settings/security" className={btn("plain")}>{tr(twoStep ? "Manage" : "Set it up")}</Link>
        </Row>
        <LinkRow href="/settings/connections" label="Connected accounts" desc="Sign in with Google or Facebook." />
      </Group>
      <Group title="Your devices" desc="Everywhere this account is signed in. Sign out what you don't recognise, then change your password.">
        {result && <div className="px-4 py-4 sm:px-6"><Outcome result={result} /></div>}
        {sessions ? sessions.map((s) => <Device key={s.id} session={s} timezone={timezone} onEnd={() => (setResult(null), s.current ? void signOut() : setEnding(s))} />) : <p className="px-4 py-4 text-sm text-stone-700 sm:px-6">{tr("Your devices can't be shown right now. You can still sign out everywhere else.")}</p>}
        {(!sessions || others.length > 0) && (
          <Row label="Other devices" desc="Sign out everywhere except this browser.">
            <Btn tone="danger" onClick={() => (setResult(null), setEnding("others"))}>{tr("Sign out other devices")}</Btn>
          </Row>
        )}
      </Group>
      {ending && (
        <Dialog title={ending === "others" ? "Sign out other devices" : "Sign out this device?"} onClose={() => setEnding(null)}>
          <p className="text-sm text-stone-700">{tr("Whoever uses it has to sign in again. It may take up to an hour to notice.")}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn tone="danger" busy={pending} onClick={() => run(() => (ending === "others" ? signOutOthersAction() : endSessionAction(ending.id)))}>{tr("Sign out")}</Btn>
            <Btn tone="plain" disabled={pending} onClick={() => setEnding(null)}>{tr("Cancel")}</Btn>
          </div>
        </Dialog>
      )}
    </>
  )
}

function Device({ session: s, timezone, onEnd }: { session: DeviceSession; timezone: string; onEnd: () => void }) {
  const tr = useTr()
  useLocale()
  const device = describeDevice(s.agent)
  const Icon = device?.phone ? Smartphone : Laptop
  const name = device ? [device.browser, device.system].filter(Boolean).join(", ") : tr("Unknown device")
  const day = (at: string) => dateTime("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: timezone }).format(new Date(at))
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-4 sm:px-6">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-stone-100 text-stone-700"><Icon className="size-5" aria-hidden /></span>
      <div className="min-w-40 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-stone-950">{name}{s.current && <Tag on>{tr("This device")}</Tag>}</p>
        <p className="mt-0.5 text-sm text-stone-600">{tr("Last active {when}", { when: day(s.seen) })}</p>
      </div>
      <Btn tone="plain" onClick={onEnd} aria-label={`${tr("Sign out")}: ${name}`}>{tr("Sign out")}</Btn>
    </div>
  )
}
