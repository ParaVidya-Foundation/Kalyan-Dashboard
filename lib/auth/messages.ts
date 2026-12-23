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
  resetLinkInvalid: "This link has expired or was already used. Request a new one below.",
  recentSignIn: "For your safety, sign out and sign in again first. Then you can set a password.",
  linkInvalid: "That link is invalid or has expired. Please request a new one.",
  sessionExpired: "Your session has expired. Please sign in again.",
  generic: "Something went wrong. Please try again.",
  notConfigured: "Sign-in is temporarily unavailable.",
  confirmFirst: "For your safety, first confirm that it's you with the button above. You then have 10 minutes.",
  oauthCancelled: "Sign-in was cancelled. Nothing was changed.",
  oauthEmail: "We didn't receive a confirmed email address from that account. Please use another way to sign in.",
  oauthExpired: "That sign-in took too long or was started in another browser. Please try again.",
  oauthTaken: "That account already belongs to another Kalyan account.",
  linkingOff: "Connecting accounts isn't switched on for this site yet.",
  emailTaken: "This email address can't be used. Please choose another one.",
  oauthProvider: "We couldn't sign you in with that account. Please try again or use your email.",
} as const

/** The words for ?error=… after a sign-in with Google or Facebook, or a link from an email. */
const LANDING: Record<string, string> = {
  link: MSG.linkInvalid,
  unavailable: MSG.notConfigured,
  cancelled: MSG.oauthCancelled,
  email: MSG.oauthEmail,
  expired: MSG.oauthExpired,
  provider: MSG.oauthProvider,
  taken: MSG.oauthTaken,
  account: MSG.accountUnavailable,
  busy: MSG.rateLimited,
}
export const oauthMessage = (reason: string): string => (Object.hasOwn(LANDING, reason) ? LANDING[reason] : MSG.generic)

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
    case "reauthentication_needed":
      return MSG.recentSignIn
    case "same_password":
      return MSG.samePassword
    case "captcha_failed":
      return MSG.captcha
    case "email_address_not_authorized":
    case "email_provider_disabled":
      return MSG.emailUnavailable
    case "manual_linking_disabled":
      return MSG.linkingOff
    case "identity_already_exists":
      return MSG.oauthTaken
    case "email_exists":
    case "email_address_invalid":
      return MSG.emailTaken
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
