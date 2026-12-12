import "server-only"
import { z } from "zod"

/**
 * Server-side configuration for Supabase (database + auth).
 *
 * Everything here is read on the server only. None of these variables use the NEXT_PUBLIC_
 * prefix, so Next.js never inlines them into browser bundles. The app runs without them
 * (guest mode, calculation tools); features that need Supabase call `getSupabaseEnv()`,
 * which throws a clear configuration error when they are missing.
 *
 * Accepted variable names:
 *   SUPABASE_URL                                    project URL (https, or http on localhost)
 *   SUPABASE_PUBLISHABLE_KEY  (legacy: SUPABASE_ANON_KEY)          low-privilege key, RLS applies
 *   SUPABASE_SECRET_KEY       (legacy: SUPABASE_SERVICE_ROLE_KEY)  bypasses RLS: admin code only
 */

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ConfigError"
  }
}

export type SupabaseEnv = {
  url: string
  publishableKey: string
  /** Present only when configured; required by the admin client alone. */
  secretKey?: string
}

type Source = Record<string, string | undefined>

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"])

const urlSchema = z
  .string()
  .url("SUPABASE_URL must be a valid URL")
  .refine((value) => {
    // zod runs refinements even after .url() fails, so guard the parse.
    if (!URL.canParse(value)) return false
    const u = new URL(value)
    return u.protocol === "https:" || (u.protocol === "http:" && LOCAL_HOSTS.has(u.hostname))
  }, "SUPABASE_URL must use https (http is allowed only for localhost)")
  .transform((value) => value.replace(/\/+$/, ""))

const keySchema = (name: string) => z.string().trim().min(20, `${name} looks too short to be a Supabase key`)

/** Role claim of a legacy JWT-format key ("anon" / "service_role"), or null for the new sb_* keys. */
export function legacyKeyRole(key: string): string | null {
  const parts = key.split(".")
  if (parts.length !== 3 || !key.startsWith("eyJ")) return null
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as { role?: unknown }
    return typeof payload.role === "string" ? payload.role : null
  } catch {
    return null
  }
}

function isPrivilegedKey(key: string): boolean {
  return key.startsWith("sb_secret_") || legacyKeyRole(key) === "service_role"
}

function isLowPrivilegeKey(key: string): boolean {
  return key.startsWith("sb_publishable_") || legacyKeyRole(key) === "anon"
}

export type EnvResult = { ok: true; env: SupabaseEnv } | { ok: false; configured: boolean; errors: string[] }

/**
 * Validate Supabase configuration without throwing.
 * `configured: false` means nothing was set at all (a normal state before Phase 2 goes live);
 * `configured: true` with errors means it was set up wrongly, which should be fixed.
 */
export function readSupabaseEnv(source: Source = process.env): EnvResult {
  const errors: string[] = []

  // A Supabase key behind NEXT_PUBLIC_ would be inlined into the browser bundle.
  for (const name of Object.keys(source)) {
    if (/^NEXT_PUBLIC_SUPABASE_.*(SECRET|SERVICE)/i.test(name) && source[name]) {
      errors.push(`${name} would expose a privileged key to the browser. Rename it to SUPABASE_SECRET_KEY.`)
    }
  }

  const rawUrl = source.SUPABASE_URL
  const rawPublishable = source.SUPABASE_PUBLISHABLE_KEY ?? source.SUPABASE_ANON_KEY
  const rawSecret = source.SUPABASE_SECRET_KEY ?? source.SUPABASE_SERVICE_ROLE_KEY

  if (!rawUrl && !rawPublishable && !rawSecret) {
    return errors.length ? { ok: false, configured: true, errors } : { ok: false, configured: false, errors: ["Supabase is not configured."] }
  }

  const url = urlSchema.safeParse(rawUrl ?? "")
  if (!rawUrl) errors.push("SUPABASE_URL is missing.")
  else if (!url.success) errors.push(url.error.issues[0].message)

  const publishable = keySchema("SUPABASE_PUBLISHABLE_KEY").safeParse(rawPublishable ?? "")
  if (!rawPublishable) errors.push("SUPABASE_PUBLISHABLE_KEY is missing.")
  else if (!publishable.success) errors.push(publishable.error.issues[0].message)
  else if (isPrivilegedKey(publishable.data)) {
    errors.push("SUPABASE_PUBLISHABLE_KEY holds a secret/service-role key. Use the publishable (anon) key there.")
  }

  let secretKey: string | undefined
  if (rawSecret) {
    const secret = keySchema("SUPABASE_SECRET_KEY").safeParse(rawSecret)
    if (!secret.success) errors.push(secret.error.issues[0].message)
    else if (isLowPrivilegeKey(secret.data)) {
      errors.push("SUPABASE_SECRET_KEY holds a publishable (anon) key. Use the secret (service-role) key there.")
    } else if (publishable.success && secret.data === publishable.data) {
      errors.push("SUPABASE_SECRET_KEY and SUPABASE_PUBLISHABLE_KEY must be different keys.")
    } else secretKey = secret.data
  }

  if (errors.length || !url.success || !publishable.success) return { ok: false, configured: true, errors }
  return { ok: true, env: { url: url.data, publishableKey: publishable.data, ...(secretKey ? { secretKey } : {}) } }
}

/** True when Supabase is fully and correctly configured. */
export function isSupabaseConfigured(source: Source = process.env): boolean {
  return readSupabaseEnv(source).ok
}

/** Validated Supabase configuration; throws ConfigError listing every problem. */
export function getSupabaseEnv(source: Source = process.env): SupabaseEnv {
  const result = readSupabaseEnv(source)
  if (!result.ok) throw new ConfigError(`Supabase configuration error: ${result.errors.join(" ")}`)
  return result.env
}

/** The privileged key, for the admin client only; throws when it is not configured. */
export function getSupabaseSecretKey(source: Source = process.env): string {
  const env = getSupabaseEnv(source)
  if (!env.secretKey) throw new ConfigError("Supabase configuration error: SUPABASE_SECRET_KEY is missing.")
  return env.secretKey
}
