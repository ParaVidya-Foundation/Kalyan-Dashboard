/**
 * User-facing auth messages. Wording never reveals whether an account exists
 * (no account enumeration), and never echoes raw server errors.
 */
export const MSG = {
  invalidCredentials: "Email or password is incorrect.",
  emailNotConfirmed: "Please confirm your email address first. Check your inbox for the link, or send a new one.",
  accountUnavailable: "This account is unavailable. Please contact support.",
  checkInbox: "Check your inbox: if this email can be used, we've sent you a link to continue.",
  resetSent: "If an account exists for this email, we've sent a link to reset your password.",
  rateLimited: "Too many attempts. Please wait a few minutes and try again.",
  emailUnavailable: "We couldn't send an email right now. Please try again later.",
  weakPassword: "Choose a stronger password: at least 8 characters with letters and numbers.",
  samePassword: "Your new password must be different from the current one.",
  captcha: "Please complete the verification check and try again.",
  linkInvalid: "That link is invalid or has expired. Please request a new one.",
  sessionExpired: "Your session has expired. Please sign in again.",
  generic: "Something went wrong. Please try again.",
  notConfigured: "Sign-in is temporarily unavailable.",
} as const

type AuthLikeError = { code?: string; status?: number; message?: string } | null | undefined

/** Map a Supabase Auth error to a safe message. Unknown errors become `fallback`. */
export function messageForAuthError(error: AuthLikeError, fallback: string = MSG.generic): string {
  if (!error) return fallback
  switch (error.code) {
    case "invalid_credentials":
      return MSG.invalidCredentials
    case "email_not_confirmed":
      return MSG.emailNotConfirmed
    case "user_banned":
      return MSG.accountUnavailable
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return MSG.rateLimited
    case "weak_password":
      return MSG.weakPassword
    case "same_password":
      return MSG.samePassword
    case "captcha_failed":
      return MSG.captcha
    case "email_address_not_authorized":
    case "email_provider_disabled":
      return MSG.emailUnavailable
    case "otp_expired":
    case "flow_state_expired":
    case "flow_state_not_found":
    case "bad_code_verifier":
      return MSG.linkInvalid
    case "session_not_found":
    case "refresh_token_not_found":
    case "reauthentication_needed":
      return MSG.sessionExpired
  }
  if (error.status === 429) return MSG.rateLimited
  return fallback
}
