"use server"

import { redirect } from "next/navigation"
import { z } from "zod"
import { MSG, messageForAuthError } from "@/lib/auth/messages"
import { fieldErrorsOf, formToObject, type FieldErrors } from "@/lib/auth/schemas"
import { getAccount, saveAccount } from "@/lib/server/account"
import { deleteAuthUser } from "@/lib/server/accounts"
import { deleteCovers } from "@/lib/server/connect/cover"
import { deletePhotos } from "@/lib/server/profile-data"
import { confirmPerson } from "@/lib/server/confirm-person"
import { isSupabaseConfigured } from "@/lib/server/env"
import { createRequestAuthClient } from "@/lib/server/supabase"
import { accountUpdateSchema, type AccountUpdate } from "./preferences"

/** Server Actions for the profile and settings pages. Inputs are re-validated here. */
export type AccountResult = { ok: boolean; message?: string; fieldErrors?: FieldErrors }

export async function updateAccountAction(input: AccountUpdate): Promise<AccountResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: MSG.notConfigured }
  const parsed = accountUpdateSchema.safeParse(input)
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error), message: parsed.error.issues[0]?.message }
  if (!(await getAccount())) return { ok: false, message: MSG.sessionExpired }
  return (await saveAccount(parsed.data)) ? { ok: true, message: "Saved." } : { ok: false, message: "Your changes couldn't be saved. Please try again." }
}

/** End every other session of this user (other browsers and devices). */
export async function signOutOthersAction(): Promise<AccountResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: MSG.notConfigured }
  const auth = await createRequestAuthClient()
  const { data } = await auth.getUser()
  if (!data.user) return { ok: false, message: MSG.sessionExpired }
  const { error } = await auth.signOut({ scope: "others" })
  return error ? { ok: false, message: messageForAuthError(error) } : { ok: true, message: "Signed out everywhere else. Other devices may take up to an hour to notice." }
}

const deleteSchema = z.object({
  password: z.string().max(72).optional(),
  confirm: z.literal("DELETE", { error: "Type DELETE to confirm." }),
  captchaToken: z.string().max(4096).optional(),
})

/** Permanently delete the signed-in user's account, after checking their password again, or for an account without one, a sign-in with its provider just now. */
export async function deleteAccountAction(_prev: AccountResult, form: FormData): Promise<AccountResult> {
  if (!isSupabaseConfigured()) return { ok: false, message: MSG.notConfigured }
  const parsed = deleteSchema.safeParse(formToObject(form))
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrorsOf(parsed.error) }

  const auth = await createRequestAuthClient()
  const { data: current } = await auth.getUser()
  const account = await getAccount()
  if (!current.user?.email || !account) return { ok: false, message: MSG.sessionExpired }
  if (account.roles.some((r) => r !== "user")) return { ok: false, message: "Admin accounts can't be deleted here." }

  const person = await confirmPerson(parsed.data)
  if (!person.ok) return person.failed

  // Database rows go with the user; photo files have to be removed first.
  if (!(await deletePhotos()) || !(await deleteCovers(current.user.id))) return { ok: false, message: MSG.generic }
  if (!(await deleteAuthUser(current.user.id))) return { ok: false, message: MSG.generic }
  await auth.signOut({ scope: "local" })
  redirect("/")
}
