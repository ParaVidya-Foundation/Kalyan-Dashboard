"use client"

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { DEFAULT_PREFERENCES } from "@/lib/account/default-preferences"
import type { Preferences } from "@/lib/account/preferences"
import { signOutAction } from "@/lib/auth/actions"
import { forgetAccountCharts, hasWaitingKundlis } from "@/lib/store"
import { syncKundlis } from "@/lib/kundli-sync"
import { AUTH_ROUTES, PROTECTED_ROUTES, matchesRoute } from "@/lib/auth/redirect"

/** Mirrors SessionUser from lib/server/session.ts (kept separate: that module is server-only). */
export type AuthUser = {
  id: string
  email: string | null
  name: string | null
  username?: string | null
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

/** Coming back to the tab re-reads the session at most this often; other tabs announce changes at once. */
const REFRESH_AFTER_MS = 60_000

const AuthContext = createContext<AuthState | null>(null)

/**
 * Signed-in state for client components (header, sidebar). The session itself lives only in
 * httpOnly cookies; this provider asks /api/auth/session who the user is, so pages can stay
 * static. Guests keep every tool: nothing here blocks rendering.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const previousPath = useRef(pathname)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthState["status"]>("loading")
  const inflight = useRef<Promise<void> | null>(null)
  const checkedAt = useRef(0)
  const knownId = useRef<string | null | undefined>(undefined)
  const channel = useRef<BroadcastChannel | null>(null)

  /** Tell this site's other tabs when someone signed in or out here. */
  const announce = useCallback((id: string | null) => {
    if (knownId.current !== undefined && knownId.current !== id) channel.current?.postMessage("changed")
    knownId.current = id
  }, [])

  const refresh = useCallback(() => {
    inflight.current ??= fetch("/api/auth/session", { cache: "no-store", credentials: "same-origin" })
      .then((r) => {
        if (!r.ok) throw new Error("Session unavailable")
        return r.json()
      })
      .then((body: { user: AuthUser | null }) => {
        setUser(body.user)
        setStatus(body.user ? "signed-in" : "guest")
        checkedAt.current = Date.now()
        announce(body.user?.id ?? null)
        // Charts opened from an account don't stay behind for the next person on this browser.
        void forgetAccountCharts(body.user?.id ?? null)
        // Kundlis that couldn't reach the account earlier.
        if (body.user) void syncKundlis(body.user.id)
      })
      .catch(() => {
        // Network trouble: keep whatever we knew; fall back to guest on first load.
        setStatus((s) => (s === "loading" ? "guest" : s))
      })
      .finally(() => {
        inflight.current = null
      })
    return inflight.current
  }, [announce])

  const signOut = useCallback(async () => {
    // Kundlis still on their way go to the account first, but a bad connection doesn't hold anyone here.
    if (user && hasWaitingKundlis()) await Promise.race([syncKundlis(user.id), new Promise((r) => setTimeout(r, 4000))])
    const result = await signOutAction()
    setUser(null)
    setStatus("guest")
    announce(null)
    void forgetAccountCharts(null)
    // A full load: nothing of the account stays in memory, and it can't get stuck behind a pending page update.
    window.location.assign(result.redirectTo ?? "/")
  }, [announce, user])

  useEffect(() => {
    void refresh()
    // Pick up sign-in/out done in another tab when the user comes back to this one.
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - checkedAt.current > REFRESH_AFTER_MS) void refresh()
    }
    document.addEventListener("visibilitychange", onVisible)
    const onOnline = () => void refresh()
    window.addEventListener("online", onOnline)
    const tabs = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("kalyan-auth")
    channel.current = tabs
    if (tabs) tabs.onmessage = () => void refresh()
    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("online", onOnline)
      tabs?.close()
      channel.current = null
    }
  }, [refresh])

  // Sign-in, email confirmation, password changes and account deletion end with a
  // redirect away from that page: re-read the session then (and only then, to avoid a request per navigation).
  useEffect(() => {
    const from = previousPath.current
    previousPath.current = pathname
    const within = from && matchesRoute(from, ["/settings"]) && matchesRoute(pathname, ["/settings"])
    if (from !== pathname && from && !within && matchesRoute(from, [...AUTH_ROUTES, ...PROTECTED_ROUTES])) void refresh()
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
