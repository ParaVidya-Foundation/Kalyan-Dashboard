import { z } from "zod"

/**
 * Real names. The checks here give a quick, clear answer; the database refuses names that pose as the site
 * or its staff whatever way they reach it (private.name_misleads, docs/usernames.md).
 */
export type NameParts = { first: string; middle: string; last: string }

export const joinName = ({ first, middle, last }: NameParts) => [first, middle, last].map((s) => s.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ")
/** The first word, the last word, and what is between them. */
export function splitName(name: string | null | undefined): NameParts {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean)
  return { first: words[0] ?? "", middle: words.slice(1, -1).join(" "), last: words.length > 1 ? words[words.length - 1] : "" }
}

// Letters of any script with their marks and joiners, and the signs that names have.
const LETTERS = /^[\p{L}\p{M}][\p{L}\p{M}\u200c\u200d '’.\-]*$/u
const STAFF = /(^|[^\p{L}])(admins?|administrator|superadmin|moderator|official|support|staff|helpdesk|webmaster|paravidya)(?![\p{L}])/iu

/** What is wrong with a name or a part of one, or null. */
export function nameProblem(value: string): string | null {
  if (!LETTERS.test(value)) return "Use letters only, as in your real name."
  if (/(\p{L})\1{2}/iu.test(value)) return "Please enter your real name."
  // Look-alike letters from another script make one name pass for another.
  if (/\p{Script=Latin}/u.test(value) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(value)) return "Please write your name in one script."
  if (STAFF.test(value)) return "Please use your real name. This one could be mistaken for Kalyan or its staff."
  return null
}

const checked = (s: string, ctx: z.RefinementCtx) => {
  const message = s && nameProblem(s)
  if (message) ctx.addIssue({ code: "custom", message })
}
const part = (empty?: string) => {
  const text = z.string().max(200).transform((s) => s.trim().replace(/\s+/g, " ")).pipe(z.string().min(empty ? 1 : 0, empty).max(40, "Use at most 40 characters."))
  return text.superRefine(checked)
}
export const namePartsSchema = { firstName: part("Enter your first name."), middleName: part().optional(), lastName: part("Enter your last name.") }

/** A whole name, as in the settings: first and last name, up to 80 characters. */
export const fullNameSchema = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1, "Enter your name.").max(80, "Use at most 80 characters."))
  .superRefine((s, ctx) => {
    checked(s, ctx)
    if (s && !splitName(s).last) ctx.addIssue({ code: "custom", message: "Enter your first and last name." })
  })
