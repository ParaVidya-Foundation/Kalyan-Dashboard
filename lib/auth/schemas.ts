import { z } from "zod"
import { namePartsSchema } from "@/lib/names"
import { USERNAME_TROUBLE } from "@/lib/usernames"

/** Version of the Terms of Service a new user accepts (the "Last updated" date on /terms). */
export const TERMS_VERSION = "2025-11-18"

/** Supabase's password rules for this project (Auth → Email): 8+ characters, letters and digits. */
export const PASSWORD_MIN = 8
// bcrypt only uses the first 72 bytes; Supabase rejects longer passwords.
export const PASSWORD_MAX = 72

export const emailSchema = z
  .string({ error: "Enter your email address." })
  .trim()
  .toLowerCase()
  .min(1, "Enter your email address.")
  .max(254, "That email address is too long.")
  .email("Enter a valid email address.")

export const newPasswordSchema = z
  .string({ error: "Enter a password." })
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .refine((v) => new TextEncoder().encode(v).length <= PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`)
  .refine((v) => /\p{L}/u.test(v) && /\p{N}/u.test(v), "Use both letters and numbers.")

// Sign-in only checks presence: the password rules may change, and old passwords must still work.
const existingPasswordSchema = z.string({ error: "Enter your password." }).min(1, "Enter your password.").max(PASSWORD_MAX)

const captchaToken = z.string().max(4096).optional()

export const signUpSchema = z.object({
  ...namePartsSchema,
  username: z.string().trim().toLowerCase().min(1, "Choose a username.").max(30, USERNAME_TROUBLE.invalid),
  email: emailSchema,
  password: newPasswordSchema,
  acceptTerms: z.literal("on", { error: "Please accept the Terms and Privacy Policy." }),
  captchaToken,
})

export const signInSchema = z.object({
  email: emailSchema,
  password: existingPasswordSchema,
  captchaToken,
})

export const emailOnlySchema = z.object({ email: emailSchema, captchaToken })

export const updatePasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string(),
    /** The password until now, asked for unless a reset link was opened. */
    currentPassword: z.string().max(PASSWORD_MAX).optional(),
    captchaToken,
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "The passwords don't match." })

export type FieldErrors = Partial<Record<string, string>>

/** Turn a FormData into a plain object of its string fields (files are ignored). */
export function formToObject(form: FormData): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of form.entries()) if (typeof value === "string") out[key] = value
  return out
}

/** First error message per field, for showing under each input. */
export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form")
    out[key] ??= issue.message
  }
  return out
}
