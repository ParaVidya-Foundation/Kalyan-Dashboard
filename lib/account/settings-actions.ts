"use server"

import { headers } from "next/headers"
import { z } from "zod"
import { AUDIENCES, PROFILE_AUDIENCES, SECTIONS, type Me } from "@/lib/connect/types"
import { MSG, messageForAuthError } from "@/lib/auth/messages"
import { isOAuthProvider } from "@/lib/auth/oauth"
import { emailOnlySchema, fieldErrorsOf, formToObject } from "@/lib/auth/schemas"
import { confirmPerson } from "@/lib/server/confirm-person"
import { isSupabaseConfigured } from "@/lib/server/env"
import { enabledProviders, oauthOrigin, rememberTrip } from "@/lib/server/oauth"
import { asUser, ResearchError } from "@/lib/server/research/db"
import { createRequestAuthClient } from "@/lib/server/supabase"
import { SITE_URL } from "@/lib/site"
import type { AccountResult } from "./actions"

/** Server Actions of the settings pages. Inputs are checked here, and rights by Supabase Auth and the database. */

const changeSchema = emailOnlySchema.extend({ password: z.string().max(72).optional() })

/** Starts a change of address. Nothing changes until the links in the emails are opened. */
export async function changeEmailAction(_prev: AccountResult, form: FormData): Promise<AccountResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: MSG.notConfigured }
  const parsed = changeSchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }
  const person = await confirmPerson(parsed.data)
  if (!person.ok) return person.failed
  if (person.user.email === parsed.data.email) return { ok: false, fieldErrors: { email: "This is already your email address." } }
  const { error } = await person.auth.updateUser({ email: parsed.data.email }, { emailRedirectTo: `${SITE_URL}/auth/confirm?next=${encodeURIComponent("/settings")}` })
  if (error) return { ok: false, message: messageForAuthError(error) }
  return { ok: true, message: "Check your inbox. Open the link we sent to the new address, and the one to your current address if you get one. Until then your email stays as it is." }
}

export async function endSessionAction(id: string): Promise<AccountResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: MSG.generic }
  try {
    await asUser<boolean>("account_session_end", { p_id: id })
    // Already gone is what was asked for.
    return { ok: true, message: "Signed out. That device may take up to an hour to notice." }
  } catch (error) {
    return { ok: false, message: error instanceof ResearchError && error.needs ? MSG.sessionExpired : MSG.generic }
  }
}

/** Joins a Google or Facebook account to this one: answers with the address to go to. A new way in, so it asks who it is first. */
export async function connectProviderAction(_prev: AccountResult & { url?: string }, form: FormData): Promise<AccountResult & { url?: string }> {
  const provider = form.get("provider")
  if (!isOAuthProvider(provider) || !(await enabledProviders()).includes(provider)) return { ok: false, message: MSG.linkingOff }
  const parsed = changeSchema.pick({ password: true, captchaToken: true }).safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, message: MSG.generic }
  const person = await confirmPerson(parsed.data)
  if (!person.ok) return person.failed
  const { data, error } = await person.auth.linkIdentity({
    provider,
    options: { redirectTo: `${oauthOrigin((await headers()).get("host"))}/auth/callback`, skipBrowserRedirect: true, ...(provider === "google" && { queryParams: { prompt: "select_account" } }) },
  })
  if (error || !data.url) return { ok: false, message: messageForAuthError(error) }
  await rememberTrip({ provider, next: "/settings/connections", popup: false, from: "login", link: true })
  return { ok: true, url: data.url }
}

export async function disconnectProviderAction(provider: string): Promise<AccountResult> {
  if (!isSupabaseConfigured() || !isOAuthProvider(provider)) return { ok: false, message: MSG.generic }
  const auth = await createRequestAuthClient()
  const { data } = await auth.getUser()
  if (!data.user) return { ok: false, message: MSG.sessionExpired }
  const identities = data.user.identities ?? []
  const one = identities.find((i) => i.provider === provider)
  if (!one) return { ok: true, message: "Disconnected." }
  // Supabase refuses this as well; asked here so the answer is a clear one.
  if (identities.length < 2) return { ok: false, message: "This is your only way to sign in, so it can't be removed." }
  const { error } = await auth.unlinkIdentity(one)
  if (error) return { ok: false, message: messageForAuthError(error) }
  // A new token, so that the rest of the site knows at once which ways to sign in are left.
  await auth.refreshSession()
  return { ok: true, message: "Disconnected." }
}

const audience = z.enum(Object.keys(AUDIENCES) as [keyof typeof AUDIENCES, ...(keyof typeof AUDIENCES)[]])
const privacySchema = z
  .strictObject({
    audience: z.enum(Object.keys(PROFILE_AUDIENCES) as [keyof typeof PROFILE_AUDIENCES, ...(keyof typeof PROFILE_AUDIENCES)[]]),
    privacy: z.partialRecord(z.enum(Object.keys(SECTIONS) as [keyof typeof SECTIONS, ...(keyof typeof SECTIONS)[]]), audience),
    showMetrics: z.boolean(),
    allowFollow: z.boolean(),
  })
  .partial()
export type PrivacyUpdate = z.input<typeof privacySchema>

/** Changes only what was touched, on top of the profile as it is now, so an old tab never undoes an edit made elsewhere. */
export async function savePrivacyAction(input: PrivacyUpdate): Promise<AccountResult> {
  const parsed = privacySchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: MSG.generic }
  try {
    const me = await asUser<Me | null>("connect_me")
    if (!me?.profile) return { ok: false, message: MSG.sessionExpired }
    const { slug: _s, cover: _c, restricted: _r, marks: _m, ...profile } = me.profile
    await asUser("connect_profile_save", { p: { ...profile, ...parsed.data, privacy: { ...profile.privacy, ...parsed.data.privacy } } })
    return { ok: true, message: "Saved." }
  } catch (error) {
    return { ok: false, message: error instanceof ResearchError ? error.message : MSG.generic }
  }
}
