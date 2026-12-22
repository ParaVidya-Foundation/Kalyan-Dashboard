import { notFound } from "next/navigation"
import { ConnectionSettings } from "@/components/settings/connections"
import { oauthMessage } from "@/lib/auth/messages"
import { isOAuthProvider } from "@/lib/auth/oauth"
import { enabledProviders } from "@/lib/server/oauth"
import { loadSignIn } from "@/lib/server/settings"

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const [signIn, enabled, { error, connected }] = await Promise.all([loadSignIn(), enabledProviders(), searchParams])
  if (!signIn) notFound()
  const joined = isOAuthProvider(connected) && signIn.connected.some((c) => c.provider === connected)
  return <ConnectionSettings signIn={signIn} enabled={enabled} news={error ? { ok: false, message: oauthMessage(error) } : joined ? { ok: true, message: "The account is connected." } : null} />
}
