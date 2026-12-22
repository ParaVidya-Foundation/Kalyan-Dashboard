"use client"

import { useActionState, useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { FormMessage, SubmitButton } from "@/components/auth/form-parts"
import { ProviderMark } from "@/components/auth/oauth-buttons"
import { Btn } from "@/components/research/library/kit"
import type { AccountResult } from "@/lib/account/actions"
import { connectProviderAction, disconnectProviderAction } from "@/lib/account/settings-actions"
import { OAUTH_NAMES, OAUTH_PROVIDERS, type OAuthProvider } from "@/lib/auth/oauth"
import { useTr } from "@/lib/i18n"
import type { SignIn } from "@/lib/server/settings"
import { LinkRow, Proof } from "./account"
import { Dialog, Group, offline, Outcome, PageTitle, Row, Tag } from "./kit"

export function ConnectionSettings({ signIn, enabled, news }: { signIn: SignIn; enabled: OAuthProvider[]; news: AccountResult | null }) {
  const tr = useTr()
  const router = useRouter()
  const [asking, setAsking] = useState<{ provider: OAuthProvider; on: boolean } | null>(null)
  const [pending, start] = useTransition()
  const [result, setResult] = useState(news)
  const known = new Map(signIn.connected.map((c) => [c.provider, c]))
  // Only what can be used: a provider that is switched on for the site, or already connected.
  const shown = OAUTH_PROVIDERS.filter((p) => known.has(p) || enabled.includes(p))
  const disconnect = (provider: OAuthProvider) =>
    start(async () => {
      const r = await disconnectProviderAction(provider).catch(offline)
      setResult(r)
      setAsking(null)
      if (r.ok) router.refresh()
    })
  return (
    <>
      <PageTitle title="Connected accounts">Other accounts you can sign in to Kalyan with. They never see your birth details or charts.</PageTitle>
      <Outcome result={result} />
      <Group title="Ways to sign in">
        <Row label="Email and password" desc={signIn.email} badge={<Tag on={signIn.hasPassword}>{tr(signIn.hasPassword ? "On" : "Not set")}</Tag>} />
        {shown.map((p) => {
          const on = known.get(p)
          return (
            <Row key={p} label={<span className="inline-flex items-center gap-2.5"><ProviderMark provider={p} />{OAUTH_NAMES[p]}</span>} badge={<Tag on={!!on}>{tr(on ? "Connected" : "Not connected")}</Tag>}
              desc={on ? (signIn.removable ? on.email && <span>{on.email}</span> : "This is your only way to sign in, so it can't be removed.") : undefined}>
              {on ? signIn.removable && <Btn tone="plain" onClick={() => setAsking({ provider: p, on: false })}>{tr("Disconnect")}</Btn> : <Btn tone="plain" onClick={() => setAsking({ provider: p, on: true })}>{tr("Connect")}</Btn>}
            </Row>
          )
        })}
        {!shown.length && <p className="px-4 py-4 text-sm text-stone-600 sm:px-6">{tr("Google and Facebook will appear here once they are available on Kalyan.")}</p>}
        <LinkRow href="/settings/security" label="Password, two-step sign-in and devices" />
      </Group>
      {asking && !asking.on && (
        <Dialog title="Disconnect this account?" onClose={() => setAsking(null)}>
          <p className="text-sm text-stone-700">{tr("You can no longer sign in with {name}. Your Kalyan account and everything in it stay.", { name: OAUTH_NAMES[asking.provider] })}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Btn tone="danger" busy={pending} onClick={() => disconnect(asking.provider)}>{tr("Disconnect")}</Btn>
            <Btn tone="plain" disabled={pending} onClick={() => setAsking(null)}>{tr("Cancel")}</Btn>
          </div>
        </Dialog>
      )}
      {asking?.on && <ConnectDialog provider={asking.provider} signIn={signIn} onClose={() => setAsking(null)} />}
    </>
  )
}

function ConnectDialog({ provider, signIn, onClose }: { provider: OAuthProvider; signIn: SignIn; onClose: () => void }) {
  const tr = useTr()
  const [state, action] = useActionState(connectProviderAction, { ok: false })
  useEffect(() => {
    if (state.url) window.location.assign(state.url)
  }, [state.url])
  return (
    <Dialog title="Connect an account" onClose={onClose}>
      <form action={action} noValidate className="space-y-4">
        <p className="text-sm text-stone-700">{tr("After this you can sign in with {name} as well. We only receive your name, email address and picture.", { name: OAUTH_NAMES[provider] })}</p>
        <input type="hidden" name="provider" value={provider} />
        <Proof hasPassword={signIn.hasPassword} providers={signIn.connected.map((c) => c.provider)} next="/settings/connections" error={state.fieldErrors?.password} resetKey={state} />
        <FormMessage ok={false}>{state.message}</FormMessage>
        <SubmitButton pendingLabel="Please wait…">{tr("Continue with {name}", { name: OAUTH_NAMES[provider] })}</SubmitButton>
      </form>
    </Dialog>
  )
}
