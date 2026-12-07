/**
 * Server-side reCAPTCHA verification.
 * Without RECAPTCHA_SECRET_KEY, verification passes in development but FAILS in
 * production, so a missing secret can never silently disable bot protection.
 */
export async function verifyRecaptcha(token: string | undefined, minScore = 0.3): Promise<boolean> {
  const secret = process.env.RECAPTCHA_SECRET_KEY
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      console.error("[recaptcha] RECAPTCHA_SECRET_KEY is not set; rejecting request.")
      return false
    }
    return true
  }
  if (!token) return false
  try {
    const res = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      cache: "no-store",
    })
    const data = (await res.json()) as { success?: boolean; score?: number }
    if (!data.success) return false
    if (typeof data.score === "number" && data.score < minScore) return false
    return true
  } catch {
    return false
  }
}
