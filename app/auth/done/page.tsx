import type { Metadata } from "next"
import { OAuthDone } from "@/components/auth/oauth-done"
import { oauthMessage } from "@/lib/auth/messages"

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false } }

/** The end of a sign-in in a window of its own: tells the page behind it and closes. */
export default async function DonePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return <OAuthDone error={typeof error === "string" ? oauthMessage(error) : undefined} />
}
