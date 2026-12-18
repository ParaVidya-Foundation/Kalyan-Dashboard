"use server"

import { z } from "zod"
import { createRequestAuthClient } from "@/lib/server/supabase"

/**
 * Two-step sign-in with an authenticator app, through Supabase Auth. Supabase keeps the secret and
 * checks the codes; a confirmed code raises the session to level 2 ("aal2"), which the database
 * asks of research staff.
 */
export type MfaResult = { ok: true; enrol?: { id: string; qr: string; secret: string } } | { ok: false; message: string }

const FAILED = "That didn't work. Please try again."
function explain(error: { code?: string; message: string }): MfaResult {
  if (error.code === "mfa_verification_failed") return { ok: false, message: "This code isn't right, or it has expired. Please enter the newest one." }
  if (error.code === "mfa_totp_enroll_not_enabled" || error.code === "mfa_totp_verify_not_enabled") return { ok: false, message: "Two-step sign-in isn't switched on for this site yet." }
  if (error.code === "insufficient_aal") return { ok: false, message: "Please confirm a code first." }
  if (error.code === "over_request_rate_limit") return { ok: false, message: "Too many attempts. Please wait a few minutes." }
  console.error("[mfa]", error.code, error.message)
  return { ok: false, message: FAILED }
}

/** Starts again if an earlier attempt was never finished. */
export async function startMfa(): Promise<MfaResult> {
  const auth = await createRequestAuthClient()
  const { data: known, error: listError } = await auth.mfa.listFactors()
  if (listError) return explain(listError)
  for (const factor of known.all) if (factor.status === "unverified") await auth.mfa.unenroll({ factorId: factor.id })
  const { data, error } = await auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${known.totp.length + 1}`, issuer: "Kalyan" })
  if (error) return explain(error)
  return { ok: true, enrol: { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret } }
}

const confirmSchema = z.object({ id: z.uuid(), code: z.string().transform((v) => v.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)) })
export async function confirmMfa(id: string, code: string): Promise<MfaResult> {
  const input = confirmSchema.safeParse({ id, code })
  if (!input.success) return { ok: false, message: "The code has six digits." }
  const { error } = await (await createRequestAuthClient()).mfa.challengeAndVerify({ factorId: input.data.id, code: input.data.code })
  return error ? explain(error) : { ok: true }
}

/** Supabase only allows this after a confirmed code in this session. */
export async function removeMfa(id: string): Promise<MfaResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: FAILED }
  const { error } = await (await createRequestAuthClient()).mfa.unenroll({ factorId: id })
  return error ? explain(error) : { ok: true }
}
