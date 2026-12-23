/** The ways an account can sign in. An account that doesn't say is one with a password, so it is asked for it. */
export function signInMethodsOf(metadata: unknown): string[] {
  const { providers, provider } = (metadata ?? {}) as { providers?: unknown; provider?: unknown }
  const listed = (Array.isArray(providers) ? providers : [provider]).filter((p): p is string => typeof p === "string")
  return listed.length ? listed : ["email"]
}

/** Did this very session (not another of the same person) begin with a provider in the last ten minutes? `amr` is from the verified token. */
export function signedInJustNow(amr: unknown, now = Date.now()): boolean {
  return Array.isArray(amr) && amr.some((m) => m?.method === "oauth" && typeof m.timestamp === "number" && now / 1000 - m.timestamp < 600)
}

/** Did this session begin with a link from an e-mail? Supabase then takes a new password without the old one. */
export const isRecovery = (amr: unknown): boolean => Array.isArray(amr) && amr.some((m) => ["otp", "magiclink", "recovery"].includes(m?.method))
