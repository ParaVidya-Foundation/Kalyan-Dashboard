"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { DEFAULT_PREFERENCES, type Preferences } from "@/lib/account/preferences"
import { signOutAction } from "@/lib/auth/actions"
import { forgetAccountCharts } from "@/lib/store"
import { AUTH_ROUTES, PROTECTED_ROUTES, matchesRoute } from "@/lib/auth/redirect"

/** Mirrors SessionUser from lib/server/session.ts (kept separate: that module is server-only). */
export type AuthUser = {
  id: string
  email: string | null
  name: string | null
  avatarUrl: string | null
  roles: string[]
  preferences: Preferences
  onboarded: boolean
}

type AuthState = {
  status: "loading" | "guest" | "signed-in"
  user: AuthUser | null
  /** Re-read the session from the server (after sign-in, or when the tab regains focus). */
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

/**
 * Signed-in state for client components (header, sidebar). The session itself lives only in
 * httpOnly cookies; this provider asks /api/auth/session who the user is, so pages can stay
 * static. Guests keep every tool: nothing here blocks rendering.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const previousPath = useRef(pathname)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthState["status"]>("loading")
  const inflight = useRef<Promise<void> | null>(null)

  const refresh = useCallback(() => {
    inflight.current ??= fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" })
      .then((r) => {
        if (!r.ok) throw new Error("Session unavailable")
        return r.json()
      })
      .then((body: { user: AuthUser | null }) => {
        setUser(body.user)
        setStatus(body.user ? "signed-in" : "guest")
        // Charts opened from an account don't stay behind for the next person on this browser.
        void forgetAccountCharts(body.user?.id ?? null)
      })
      .catch(() => {
        // Network trouble: keep whatever we knew; fall back to guest on first load.
        setStatus((s) => (s === "loading" ? "guest" : s))
      })
      .finally(() => {
        inflight.current = null
      })
    return inflight.current
  }, [])

  const signOut = useCallback(async () => {
    const result = await signOutAction()
    setUser(null)
    setStatus("guest")
    void forgetAccountCharts(null)
    router.replace(result.redirectTo ?? "/")
    router.refresh()
  }, [router])

  useEffect(() => {
    void refresh()
    // Pick up sign-in/out done in another tab when the user comes back to this one.
    const onVisible = () => document.visibilityState === "visible" && void refresh()
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [refresh])

  // Sign-in, email confirmation, password changes and account deletion (on /settings) end with a
  // redirect away from that page: re-read the session then (and only then, to avoid a request per navigation).
  useEffect(() => {
    const from = previousPath.current
    previousPath.current = pathname
    if (from !== pathname && from && matchesRoute(from, [...AUTH_ROUTES, ...PROTECTED_ROUTES, "/settings"])) void refresh()
  }, [pathname, refresh])

  const value = useMemo(() => ({ status, user, refresh, signOut }), [status, user, refresh, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>")
  return ctx
}

/** The signed-in user's saved preferences, or the defaults for guests and while loading. */
export function usePreferences(): Preferences {
  return useAuth().user?.preferences ?? DEFAULT_PREFERENCES
}
