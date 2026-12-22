import { expect } from "vitest"
import { PUBLISHABLE_KEY, SECRET_KEY, startLocalSupabase } from "./local-supabase"

/** Shared by the KALYAN Connect permission tests: the real migrations, asked the way a hand-made request would. All people are made up. */
export type Local = Awaited<ReturnType<typeof startLocalSupabase>>
export type User = Awaited<ReturnType<Local["createUser"]>>
export type Who = User | "guest" | "server"
export type Reply = { data: any; code?: string; message?: string; raw: string }

export async function connectLab() {
  const local = await startLocalSupabase()

  async function call(who: Who, fn: string, args: object = {}, aal = "aal2"): Promise<Reply> {
    const headers: Record<string, string> = { apikey: who === "server" ? SECRET_KEY : PUBLISHABLE_KEY, "content-type": "application/json" }
    if (typeof who === "object") headers.authorization = `Bearer ${local.token(who, aal)}`
    const response = await fetch(`${local.url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args) })
    const raw = await response.text()
    const body = raw ? JSON.parse(raw) : null
    return response.ok ? { data: body, raw } : { data: null, code: body.code, message: body.message, raw }
  }
  async function good(who: Who, fn: string, args: object = {}, aal?: string) {
    const reply = await call(who, fn, args, aal)
    expect(reply.message, fn).toBeUndefined()
    return reply.data
  }
  async function refused(who: Who, fn: string, args: object = {}, code = "42501", aal?: string) {
    const reply = await call(who, fn, args, aal)
    expect([fn, reply.code]).toEqual([fn, code])
    return reply.message
  }
  const sql = async <T = any>(text: string) => (await local.pg.query<T>(text)).rows

  const profile = (name: string, over: object = {}) => ({
    name, kind: "astrologer", headline: `${name} headline`, biography: `${name} biography`, expertise: ["Lantern Method"], interests: ["Tide Tables"], systems: ["jaimini"], skills: ["Chart Reading"], languages: ["hi"],
    affiliation: "Lantern College", affiliations: [{ name: "Harbour Society", role: "Fellow" }], education: [{ title: "Course One", place: "Lantern College", from: "2001", to: "2003" }],
    experience: [{ title: "Reader", place: "Harbour", from: "2004" }], city: "Testville", country: "Testland", orcid: null, links: [{ label: "Site", url: "https://example.test/me" }],
    audience: "public", privacy: {}, showMetrics: true, allowFollow: true, ...over,
  })
  /** A member with a professional profile; `over` changes it. */
  async function member(name: string, over: object = {}, role?: any): Promise<User & { slug: string }> {
    const user = await local.createUser(`${name.toLowerCase().replace(/\W+/g, "-")}@kalyan.test`, { name, ...(role && { role }) })
    const slug = await good(user, "connect_join", { p_name: name, p_kind: "astrologer" })
    await good(user, "connect_profile_save", { p: profile(name, over) })
    return { ...user, slug }
  }
  const person = (who: Who, slug: string) => good(who, "connect_person", { p_slug: slug })
  /** Two people who follow each other ("mutual"). */
  async function connect(a: User, b: User) {
    await good(a, "connect_follow", { p_user: b.id, p_on: true })
    await good(b, "connect_follow", { p_user: a.id, p_on: true })
  }
  const notes = async (who: User) => (await good(who, "connect_notifications")).items as { id: number; kind: string; title: string; href: string; read: boolean }[]
  /** Daily limits are tested on their own. */
  const noLimits = () => local.pg.exec("create or replace function private.research_throttle(p_action text, p_max integer, p_seconds integer) returns void language sql as $$ select null::void $$;")
  return { local, call, good, refused, sql, profile, member, person, connect, notes, noLimits, close: () => local.close() }
}
export type Lab = Awaited<ReturnType<typeof connectLab>>
