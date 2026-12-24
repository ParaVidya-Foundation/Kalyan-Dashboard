"use server"

import { z } from "zod"
import { MSG } from "@/lib/auth/messages"
import { fieldErrorsOf } from "@/lib/auth/schemas"
import { ChartInputError, computeBirthChart } from "@/lib/astro/chart"
import type { BirthChart, BirthInput, ChartOptions } from "@/lib/astro/types"
import { getNoticeCentre } from "@/lib/server/notices"
import { getSessionUser } from "@/lib/server/session"
import { deleteAccountChart, deleteBirthData, markOnboarded, recordBirthConsent, saveAccountChart, saveDetails } from "@/lib/server/profile-data"
import type { AccountResult } from "./actions"
import { accountChartSchema, detailsUpdateSchema, ownBirthSchema, type AccountChartInput, type DetailsUpdate } from "./details"

/** Server Actions for onboarding and the profile page. Inputs are re-validated here; RLS decides what may be written. */
const FAILED = "That couldn't be saved. Please try again."

const signedIn = async () => (await getSessionUser().catch(() => null))?.status === "active"
const invalid = (error: z.ZodError): AccountResult => ({ ok: false, fieldErrors: fieldErrorsOf(error), message: error.issues[0]?.message })

function compute(input: BirthInput, options?: ChartOptions): BirthChart | AccountResult {
  try {
    return computeBirthChart(input, options ?? {})
  } catch (error) {
    return { ok: false, message: error instanceof ChartInputError || error instanceof RangeError ? error.message : "The chart couldn't be calculated. Please check the details." }
  }
}

export async function saveDetailsAction(input: DetailsUpdate): Promise<AccountResult> {
  const parsed = detailsUpdateSchema.safeParse(input)
  if (!parsed.success) return invalid(parsed.error)
  if (!(await signedIn())) return { ok: false, message: MSG.sessionExpired }
  return (await saveDetails(parsed.data)) ? { ok: true, message: "Saved." } : { ok: false, message: FAILED }
}

/** Save the user's own birth details and return the calculated chart. */
export async function saveOwnBirthAction(item: AccountChartInput): Promise<AccountResult & { chart?: BirthChart }> {
  const input = ownBirthSchema.safeParse(item?.input)
  if (!input.success) return invalid(input.error)
  const options = accountChartSchema.shape.options.safeParse(item.options)
  if (!options.success) return invalid(options.error)
  if (!(await signedIn())) return { ok: false, message: MSG.sessionExpired }
  const chart = compute(input.data, options.data)
  if ("ok" in chart) return chart
  if (!(await recordBirthConsent())) return { ok: false, message: FAILED }
  const result = await saveAccountChart({ input: input.data, options: options.data }, chart, true)
  if (result === "limit") return { ok: false, message: "Your account is full. Delete a kundli you no longer need first." }
  return result === "saved" ? { ok: true, message: "Saved.", chart } : { ok: false, message: FAILED }
}

/** Save a kundli from this browser to the account. */
export async function saveChartAction(item: AccountChartInput): Promise<AccountResult> {
  const parsed = accountChartSchema.safeParse(item)
  if (!parsed.success) return invalid(parsed.error)
  if (!(await signedIn())) return { ok: false, message: MSG.sessionExpired }
  const chart = compute(parsed.data.input, parsed.data.options)
  if ("ok" in chart) return chart
  if (!(await recordBirthConsent())) return { ok: false, message: FAILED }
  const result = await saveAccountChart(parsed.data, chart, false)
  if (result === "limit") return { ok: false, message: "Your account is full. Delete a kundli you no longer need first." }
  return result === "failed" ? { ok: false, message: FAILED } : { ok: true, message: result === "exists" ? "Already in your account." : "Saved to your account." }
}

export async function deleteChartAction(id: string): Promise<AccountResult> {
  if (!z.uuid().safeParse(id).success) return { ok: false, message: FAILED }
  return (await deleteAccountChart(id)) ? { ok: true, message: "Deleted." } : { ok: false, message: "That couldn't be deleted. Please try again." }
}

export async function deleteBirthDataAction(): Promise<AccountResult> {
  return (await deleteBirthData()) ? { ok: true, message: "Your birth data was deleted from your account." } : { ok: false, message: "That couldn't be deleted. Please try again." }
}

/** The welcome steps end only with an email address and a place: of birth, or where the person lives. */
export async function finishOnboardingAction(): Promise<AccountResult> {
  const user = await getSessionUser().catch(() => null)
  if (!user) return { ok: false, message: MSG.sessionExpired }
  if (!user.email) return { ok: false, message: "Add your email address in the settings first." }
  // When this can't be read right now, nobody is held up.
  const centre = await getNoticeCentre().catch(() => null)
  if (centre && !centre.settings.place && !centre.birthPlace) return { ok: false, message: "Choose your town or city first." }
  return (await markOnboarded()) ? { ok: true } : { ok: false, message: FAILED }
}
