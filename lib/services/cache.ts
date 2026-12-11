/**
 * Small in-memory request cache for the browser-side service clients.
 *
 * Calculations are deterministic for a given input, so revisiting a page (or switching back
 * to a year already shown) can reuse the earlier response instead of recomputing on the server.
 * In-flight promises are shared, so two components asking at once send one request.
 * A failed request is evicted, so the next attempt retries. Lives only for the page session.
 */
type Entry = { at: number; value: Promise<unknown> }

export class RequestCache {
  private entries = new Map<string, Entry>()

  constructor(
    private maxEntries = 50,
    private now: () => number = () => Date.now(),
  ) {}

  get<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key)
    if (hit && this.now() - hit.at < ttlMs) {
      // Refresh recency for LRU eviction.
      this.entries.delete(key)
      this.entries.set(key, hit)
      return hit.value as Promise<T>
    }
    const value = load()
    const entry: Entry = { at: this.now(), value }
    this.entries.set(key, entry)
    value.catch(() => {
      if (this.entries.get(key) === entry) this.entries.delete(key)
    })
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
    return value
  }

  clear(): void {
    this.entries.clear()
  }

  get size(): number {
    return this.entries.size
  }
}
