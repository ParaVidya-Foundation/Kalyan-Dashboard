import type { Preferences } from "./preferences"

/**
 * Preferences of guests and of signed-in users while loading. Written out rather than parsed,
 * so the sign-in provider, which is on every page, doesn't bring the validation library along.
 * A test keeps this equal to `parsePreferences({})`.
 */
export const DEFAULT_PREFERENCES: Preferences = {
  location: "",
  bio: "",
  chartStyle: "auto",
  language: null,
  ayanamsa: "lahiri",
  nodeType: "mean",
  dashaYear: "julian",
  textSize: "normal",
  motion: "auto",
  emailRituals: false,
  emailTests: false,
  emailStore: false,
  locale: "en",
  timezone: "Asia/Kolkata",
}
