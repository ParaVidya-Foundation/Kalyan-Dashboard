"use client"

import { useEffect } from "react"
import Link from "next/link"
import { AuthCard, FormMessage } from "./form-parts"
import { OAUTH_CHANNEL, type OAuthNews } from "@/lib/auth/oauth"
import { useTr } from "@/lib/i18n"

export function OAuthDone({ error }: { error?: string }) {
  const tr = useTr()
  useEffect(() => {
    const news: OAuthNews = error ? { ok: false, error } : { ok: true }
    const channel = new BroadcastChannel(OAUTH_CHANNEL)
    channel.postMessage(news)
    channel.close()
    // A moment, so the message is on its way. Browsers that refuse to close leave the words below.
    const timer = setTimeout(() => window.close(), 150)
    return () => clearTimeout(timer)
  }, [error])
  return (
    <AuthCard title={error ? "Sign in" : "You're signed in"}>
      <div className="space-y-4 text-center">
        <FormMessage ok={!error}>{error ?? "You can close this window and carry on where you were."}</FormMessage>
        <Link href={error ? "/login" : "/"} className="text-sm font-medium text-amber-700 hover:underline">
          {error ? tr("Back to sign in") : tr("Go to Kalyan")}
        </Link>
      </div>
    </AuthCard>
  )
}
