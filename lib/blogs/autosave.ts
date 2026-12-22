import type { Article, State } from "./types"

/**
 * Saving while somebody writes. It knows nothing about the page: the editor calls `touch` after every change and
 * draws the state it is told.
 *
 *  - A change is sent 1.5 seconds after the last key, and at least every 10 seconds; one request at a time.
 *  - Every save names the version it started from. If the database has a newer one, the state becomes "conflict" and nothing
 *    more is sent until the writer decides.
 *  - A save without an answer is sent again exactly as it was, under the same key. The database counts it once, so a lost
 *    answer never looks like somebody else's change.
 */
export type SaveRequest = { id: string | null; version: number; key: string; manual: boolean; summary: string | null; keep: boolean; article: Article }
export type SaveAnswer = { ok: true; state: State } | { ok: false; kind: "retry" | "conflict" | "refused" | "sign-in"; message: string }
export type SaveState = { phase: "idle" | "dirty" | "saving" | "saved" | "error" | "conflict"; message?: string; at?: number }

type Options = {
  id: string | null
  version: number
  snapshot: () => Article
  send: (request: SaveRequest, leaving: boolean) => Promise<SaveAnswer>
  onState: (state: SaveState) => void
  /** The database's answer after each save. */
  onSaved: (state: State, clean: boolean) => void
  newKey?: () => string
}
const PAUSE = 1_500
const LONGEST = 10_000

export class Saver {
  id: string | null
  version: number
  private seq = 0
  private savedSeq = 0
  private firstChange = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private running: Promise<boolean> | null = null
  private pending: { request: SaveRequest; seq: number } | null = null
  private failures = 0
  private stopped = false
  private closed = false
  /** Set while only a deliberate save is allowed (an editor changing somebody else's text). */
  manualOnly = false

  constructor(private o: Options) {
    this.id = o.id
    this.version = o.version
  }

  get dirty() {
    return this.seq !== this.savedSeq
  }
  get conflict() {
    return this.stopped
  }

  touch() {
    if (!this.dirty) this.firstChange = Date.now()
    this.seq++
    if (this.stopped) return
    if (!this.running && !this.failures) this.o.onState({ phase: "dirty" })
    // After a failure the retry has its own rhythm, and the end of a running save looks for newer text itself.
    if (!this.failures && !this.running) this.schedule(Math.min(PAUSE, Math.max(0, this.firstChange + LONGEST - Date.now())))
  }

  private schedule(wait: number) {
    if (this.manualOnly || this.closed) return
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), wait)
  }

  /** Save now. True when everything written so far is in the database. */
  async flush({ manual = false, summary = null, keep = false, leaving = false }: { manual?: boolean; summary?: string | null; keep?: boolean; leaving?: boolean } = {}): Promise<boolean> {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    while (this.running) await this.running
    if (this.stopped) return false
    // First what may already have arrived, then what was written since.
    if (this.pending && !(await this.run(this.pending, leaving))) return false
    if (!this.dirty && !manual && this.id) return true
    const request: SaveRequest = { id: this.id, version: this.version, key: (this.o.newKey ?? (() => crypto.randomUUID()))(), manual, summary, keep, article: this.o.snapshot() }
    return this.run({ request, seq: this.seq }, leaving)
  }

  private run(job: { request: SaveRequest; seq: number }, leaving: boolean): Promise<boolean> {
    this.running = this.attempt(job, leaving).finally(() => (this.running = null))
    return this.running
  }
  private async attempt(job: { request: SaveRequest; seq: number }, leaving: boolean): Promise<boolean> {
    this.pending = job
    this.o.onState({ phase: "saving" })
    const answer = await this.o.send(job.request, leaving).catch((): SaveAnswer => ({ ok: false, kind: "retry", message: "You're offline or the server can't be reached. Your text is kept on this device." }))
    if (answer.ok) {
      this.pending = null
      this.failures = 0
      this.id = answer.state.id
      this.version = answer.state.version
      this.savedSeq = job.seq
      this.o.onSaved(answer.state, !this.dirty)
      this.o.onState(this.dirty ? { phase: "dirty" } : { phase: "saved", at: Date.now() })
      if (this.dirty) {
        this.firstChange = Date.now()
        this.schedule(PAUSE)
      }
      return !this.dirty
    }
    if (answer.kind === "conflict") {
      this.stopped = true
      this.pending = null
      this.o.onState({ phase: "conflict", message: answer.message })
      return false
    }
    this.o.onState({ phase: "error", message: answer.message })
    // A refusal won't change by itself; the next change tries again.
    if (answer.kind === "refused") {
      this.pending = null
      if (this.seq !== job.seq) this.schedule(PAUSE)
    } else {
      this.failures++
      this.schedule(Math.min(60_000, 3_000 * 2 ** (this.failures - 1)))
    }
    return false
  }

  /** After a conflict: go on from the version the database has now. */
  resume(version: number) {
    this.stopped = false
    this.failures = 0
    this.version = version
  }
  /** The text here was given up for the one in the database. */
  discard(version: number) {
    this.resume(version)
    this.savedSeq = this.seq
  }
  /** The database moved on by something done here (sent in, taken back): the text is the same. */
  accept(state: State) {
    this.version = state.version
  }
  /** The connection is back. */
  retry() {
    if (this.failures && !this.running && !this.closed) void this.flush()
  }
  /** The editor is open (again). */
  start() {
    this.closed = false
  }
  /** The editor is closed: what is on its way may arrive, but nothing is tried again. The copy on the device takes over. */
  stop() {
    this.closed = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
}
