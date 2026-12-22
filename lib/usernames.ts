/**
 * Usernames are the address of a profile: /username. Letters, digits and single hyphens, all lower case.
 * The database decides who gets which name (supabase/migrations/20261222100000_usernames.sql); its own list
 * of reserved names must hold every page of the site, and lib/server/connect/__tests__/usernames.test.ts
 * reads the app folder to make sure it does.
 */
export const USERNAME = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Pages at the first level whose names would pass as a username. */
export const PAGES = new Set([
  "account", "admin", "advanced", "ai", "api", "auth", "blogs", "calculations", "charts", "contact", "dasha", "dashboard", "education", "forgot-password", "login", "match-making", "muhurta", "network",
  "notifications", "numerology", "panchang", "paper-view", "people", "privacy", "profile", "projects", "research", "settings", "signup", "store", "terms", "welcome", "your-test",
])

/** Whether this address is somebody's profile. */
export const isProfilePath = (path: string) => USERNAME.test(path.slice(1)) && !PAGES.has(path.slice(1))
