import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Saver, type SaveAnswer, type SaveRequest, type SaveState } from "../autosave"
import { EMPTY_DOC } from "../doc"
import type { Article, State } from "../types"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** A pretend database with the same rule as the real one: a save must name the current version, and a key counts once. */
function lab({ id = "a1" as string | null } = {}) {
  const db = { version: 3, title: "start", key: "", saves: 0 }
  const states: SaveState[] = [], sent: SaveRequest[] = []
  let text = "start", n = 0
  let network: "up" | "down" | "answer-lost" = "up"
  let refuse: SaveAnswer | null = null
  const store = (r: SaveRequest): SaveAnswer => {
    if (r.key === db.key && db.version === r.version + 1) return { ok: true, state: { id: "a1", version: db.version } as State }
    if (r.id && r.version !== db.version) return { ok: false, kind: "conflict", message: "changed" }
    Object.assign(db, { version: r.id ? db.version + 1 : 1, title: r.article.title, key: r.key, saves: db.saves + 1 })
    return { ok: true, state: { id: "a1", version: db.version } as State }
  }
  const saver = new Saver({
    id, version: id ? 3 : 0, newKey: () => `k${++n}`, onState: (s) => states.push(s), onSaved: () => {},
    snapshot: () => ({ title: text, content: EMPTY_DOC }) as unknown as Article,
    send: async (r) => {
      sent.push(r)
      await new Promise((done) => setTimeout(done, 200))
      if (refuse) return refuse
      if (network === "down") throw new TypeError("offline")
      const answer = store(r)
      if (network === "answer-lost") throw new TypeError("offline")
      return answer
    },
  })
  return { db, states, sent, saver, write: (t: string) => ((text = t), saver.touch()), net: (v: typeof network) => (network = v), refuse: (v: SaveAnswer | null) => (refuse = v), phase: () => states.at(-1)?.phase }
}

describe("autosave", () => {
  it("a closed editor sends what is left once and never tries again, so old text can't come back later", async () => {
    const l = lab()
    l.net("down")
    l.write("left behind")
    void l.saver.flush({ leaving: true })
    l.saver.stop()
    await vi.advanceTimersByTimeAsync(1_000)
    l.net("up")
    l.saver.retry()
    await vi.advanceTimersByTimeAsync(300_000)
    expect([l.sent.length, l.db.title]).toEqual([1, "start"])
  })
  it("waits for a pause: many keys, one request", async () => {
    const l = lab()
    for (let i = 0; i < 20; i++) { l.write(`t${i}`); await vi.advanceTimersByTimeAsync(100) }
    expect(l.sent.length).toBe(0)
    await vi.advanceTimersByTimeAsync(2_000)
    expect([l.sent.length, l.db.title, l.phase()]).toEqual([1, "t19", "saved"])
  })
  it("doesn't wait for ever while somebody keeps typing", async () => {
    const l = lab()
    for (let i = 0; i < 130; i++) { l.write(`t${i}`); await vi.advanceTimersByTimeAsync(100) }
    expect(l.db.saves).toBe(1)
    await vi.advanceTimersByTimeAsync(5_000)
    expect(l.db.title).toBe("t129")
  })
  it("never has two requests under way, and sends what was written meanwhile", async () => {
    const l = lab()
    l.write("one")
    await vi.advanceTimersByTimeAsync(1_600)
    l.write("two")
    const done = l.saver.flush()
    expect(l.sent.length).toBe(1)
    await vi.advanceTimersByTimeAsync(3_000)
    expect(await done).toBe(true)
    expect(l.sent.map((r) => [r.version, r.article.title])).toEqual([[3, "one"], [4, "two"]])
  })
  it("offline: tries again by itself, and at once when the connection returns", async () => {
    const l = lab()
    l.net("down")
    l.write("written offline")
    await vi.advanceTimersByTimeAsync(2_000)
    expect([l.phase(), l.saver.dirty]).toEqual(["error", true])
    l.net("up")
    l.saver.retry()
    await vi.advanceTimersByTimeAsync(300)
    expect([l.phase(), l.db.title]).toEqual(["saved", "written offline"])
  })
  it("a lost answer isn't mistaken for somebody else's change, even after more was written", async () => {
    const l = lab()
    l.net("answer-lost")
    l.write("first")
    await vi.advanceTimersByTimeAsync(1_800)
    expect([l.db.title, l.phase()]).toEqual(["first", "error"])
    l.write("second")
    l.net("up")
    await vi.advanceTimersByTimeAsync(8_000)
    expect([l.db.title, l.db.saves, l.phase()]).toEqual(["second", 2, "saved"])
  })
  it("stops at a conflict and sends nothing until the writer decides", async () => {
    const l = lab()
    l.db.version = 7
    l.write("older copy")
    await vi.advanceTimersByTimeAsync(2_000)
    expect(l.phase()).toBe("conflict")
    l.write("more")
    await vi.advanceTimersByTimeAsync(60_000)
    expect([l.sent.length, l.db.title]).toEqual([1, "start"])
    l.saver.resume(7)
    const done = l.saver.flush({ manual: true, keep: true })
    await vi.advanceTimersByTimeAsync(300)
    expect([await done, l.db.title, l.sent[1].keep]).toEqual([true, "more", true])
  })
  it("a refusal isn't repeated until something changes", async () => {
    const l = lab()
    l.refuse({ ok: false, kind: "refused", message: "That address is taken." })
    l.write("x")
    await vi.advanceTimersByTimeAsync(120_000)
    expect([l.sent.length, l.states.at(-1)?.message]).toEqual([1, "That address is taken."])
    l.refuse(null)
    l.write("y")
    await vi.advanceTimersByTimeAsync(2_000)
    expect(l.db.title).toBe("y")
  })
  it("a new article is made once; saving by hand works without a change", async () => {
    const l = lab({ id: null })
    const [a, b] = [l.saver.flush(), l.saver.flush()]
    await vi.advanceTimersByTimeAsync(500)
    expect([await a, await b, l.sent.length, l.saver.id]).toEqual([true, true, 1, "a1"])
    const c = l.saver.flush({ manual: true })
    await vi.advanceTimersByTimeAsync(300)
    expect([await c, l.sent[1].manual]).toEqual([true, true])
  })
  it("saves nothing by itself in manual mode", async () => {
    const l = lab()
    l.saver.manualOnly = true
    l.write("x")
    await vi.advanceTimersByTimeAsync(60_000)
    expect(l.sent.length).toBe(0)
  })
})
