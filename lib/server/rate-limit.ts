import "server-only"
import { NextResponse } from "next/server"
import { clientIpFrom } from "@/lib/auth/client-ip"

/**
 * Request limits for the calculation routes, counted per visitor in this server's memory.
 *
 * This stops one client from keeping a server busy. It is not a global quota: each server
 * instance counts on its own, and counts are lost when an instance stops. A hard limit across
 * all instances belongs at the edge (see "Rate limits" in docs/codebase-audit.md).
 * Limits are generous because many phones in India share one address.
 */
export const LIMITS = {
  /** Charts, matching, transits, predictions, Panchang. */
  calculation: { limit: 90, windowMs: 60_000 },
  /** Birth time rectification: several seconds of work each. */
  rectification: { limit: 12, windowMs: 60_000 },
  /** Birthplace search: one request per pause in typing. */
  search: { limit: 240, windowMs: 60_000 },
  /** Research papers: pages (text and picture) while reading. */
  reading: { limit: 400, windowMs: 60_000 },
  /** Downloads and reports. */
  files: { limit: 30, windowMs: 60_000 },
  /** Is this username free: one request per pause in typing. */
  username: { limit: 60, windowMs: 60_000 },
} as const

type Window = { start: number; count: number; previous: number }

/** Sliding window: the previous window counts in proportion to how much of it is still in view. */
export class RateLimiter {
  private windows = new Map<string, Window>()

  constructor(
    private limit: number,
    private windowMs: number,
    private maxKeys = 20_000,
    private now: () => number = Date.now,
  ) {}

  /** Seconds to wait, or 0 when the request is allowed. */
  hit(key: string): number {
    const now = this.now()
    let w = this.windows.get(key)
    const age = w ? now - w.start : Infinity
    if (!w || age >= 2 * this.windowMs) w = { start: now, count: 0, previous: 0 }
    else if (age >= this.windowMs) w = { start: w.start + this.windowMs, count: 0, previous: w.count }
    const elapsed = now - w.start
    const used = w.previous * (1 - elapsed / this.windowMs) + w.count
    if (used + 1 <= this.limit) w.count++
    // Re-insert, so the keys dropped when full are the ones idle for longest.
    this.windows.delete(key)
    this.windows.set(key, w)
    if (this.windows.size > this.maxKeys) this.windows.delete(this.windows.keys().next().value!)
    return used + 1 <= this.limit ? 0 : Math.max(1, Math.ceil((this.windowMs - elapsed) / 1000))
  }
}

const limiters = {
  calculation: new RateLimiter(LIMITS.calculation.limit, LIMITS.calculation.windowMs),
  rectification: new RateLimiter(LIMITS.rectification.limit, LIMITS.rectification.windowMs),
  search: new RateLimiter(LIMITS.search.limit, LIMITS.search.windowMs),
  reading: new RateLimiter(LIMITS.reading.limit, LIMITS.reading.windowMs),
  files: new RateLimiter(LIMITS.files.limit, LIMITS.files.windowMs),
  username: new RateLimiter(LIMITS.username.limit, LIMITS.username.windowMs),
}

/** A ready 429 response, or null to go on. Requests without a known address (local use) are not limited. */
export function tooMany(request: Request, kind: keyof typeof LIMITS, userId?: string): NextResponse | null {
  const ip = clientIpFrom(request.headers)
  const key = userId ? `user:${userId}` : ip && `ip:${ip}`
  if (!key) return null
  const wait = limiters[kind].hit(key)
  if (!wait) return null
  return NextResponse.json(
    { error: "Too many requests. Please wait a moment and try again." },
    { status: 429, headers: { "Retry-After": String(wait), "Cache-Control": "no-store" } },
  )
}
