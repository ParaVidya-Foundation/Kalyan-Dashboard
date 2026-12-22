import "server-only"
import { cache } from "react"
import { isOAuthProvider, type OAuthProvider } from "@/lib/auth/oauth"
import { signInMethodsOf } from "@/lib/auth/recent"
import type { DeviceSession } from "@/lib/account/devices"
import { asUser } from "./research/db"
import { createRequestAuthClient } from "./supabase"

/** How this person gets into their account. Asked from Supabase Auth, so it is right even just after a change. */
export type SignIn = {
  email: string
  /** A new address that still waits for its confirmation link. */
  newEmail: string | null
  hasPassword: boolean
  /** Two-step sign-in is on. */
  twoStep: boolean
  connected: { provider: OAuthProvider; email: string | null; since: string | null }[]
  /** Supabase refuses to remove the last way in. */
  removable: boolean
}

export const loadSignIn = cache(async (): Promise<SignIn | null> => {
  const { data } = await (await createRequestAuthClient()).getUser()
  const user = data.user
  if (!user) return null
  const identities = user.identities ?? []
  return {
    email: user.email ?? "",
    newEmail: user.new_email ?? null,
    hasPassword: signInMethodsOf(user.app_metadata).includes("email"),
    twoStep: !!user.factors?.some((f) => f.status === "verified"),
    connected: identities.flatMap((i) => (isOAuthProvider(i.provider) ? [{ provider: i.provider, email: typeof i.identity_data?.email === "string" ? i.identity_data.email : null, since: i.created_at ?? null }] : [])),
    removable: identities.length > 1,
  }
})

/** The devices the account is signed in on, or null when they can't be read. */
export const loadSessions = () => asUser<DeviceSession[]>("account_sessions").catch(() => null)
