/**
 * Usernames are the address of a profile: /username. Lower-case letters and single hyphens; older ones may have digits (docs/usernames.md).
 * The database decides who gets which name (supabase/migrations/20261222100000_usernames.sql); its own list
 * of reserved names must hold every page of the site, and lib/server/connect/__tests__/usernames.test.ts
 * reads the app folder to make sure it does.
 */
export const USERNAME = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Pages at the first level whose names would pass as a username. */
export const PAGES = new Set([
  "account", "admin", "advanced", "ai", "api", "auth", "birth-time-rectification", "blogs", "calculations", "charts", "contact", "dasha", "dashboard", "education", "forgot-password", "login", "match-making", "muhurta", "network",
  "notifications", "numerology", "panchang", "paper-view", "people", "privacy", "profile", "projects", "research", "reset-password", "scripture", "settings", "signup", "store", "terms", "welcome", "your-test",
])

/** Whether this address is somebody's profile. */
export const isProfilePath = (path: string) => USERNAME.test(path.slice(1)) && !PAGES.has(path.slice(1))

/** The placeholder of an account that has no username of its own yet. */
export const isPlaceholder = (username: string | null | undefined) => /^member-[a-z0-9]{6}$/.test(username ?? "")

/** What the database says about a username (null when none was asked about), and free ones for the name. */
export type UsernameAnswer = { state: "free" | "taken" | "reserved" | "invalid" | null; ideas: string[] }
export const USERNAME_TROUBLE = {
  taken: "That username is taken.",
  reserved: "That username is reserved.",
  invalid: "A username has 3 to 30 letters or single hyphens.",
} as const
