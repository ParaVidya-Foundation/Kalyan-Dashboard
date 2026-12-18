import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { connectLab, type Lab, type User, type Who } from "@/test/support/connect"
import { PUBLISHABLE_KEY, SECRET_KEY } from "@/test/support/local-supabase"

/** Profiles, birth details and the network: who sees what, asked of the database directly. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

type Member = User & { slug: string }
let lab: Lab
let owner: Member, friend: Member, follower: Member, stranger: Member, blocked: Member, hidden: Member
let reader: User, suspended: Member, moderator: User, editor: User, admin: User, boss: User
const SIGNS = { Ascendant: 4, Sun: 7, Moon: 1, Mars: 2, Mercury: 7, Jupiter: 9, Venus: 6, Saturn: 10, Rahu: 3, Ketu: 9 }
/** Made-up birth details, written so that each one is easy to find in an answer. */
const SECRETS = { date: "1987-03-21", time: "04:37", place: "Secretville" }
const closed = { date: "private", time: "private", place: "private", chart: "private", placements: "private", show: [], signs: SIGNS }
const birth = (over: object) => lab.good(owner, "connect_birth_save", { p: { ...closed, ...over } })

beforeAll(async () => {
  lab = await connectLab()
  await lab.noLimits()
  ;[owner, friend, follower, stranger, blocked, hidden, suspended] = [await lab.member("Olive Owner"), await lab.member("Finn Friend"), await lab.member("Fay Follower"), await lab.member("Sam Stranger"), await lab.member("Bo Blocked"), await lab.member("Hana Hidden", { audience: "private" }), await lab.member("Sol Suspended")]
  const make = (name: string, role?: any) => lab.local.createUser(`${name}@kalyan.test`, role && { role })
  ;[reader, moderator, editor, admin, boss] = [await make("reader"), await make("moderator", "moderator"), await make("editor", "editor"), await make("admin", "admin"), await make("boss", "super_admin")]
  await lab.connect(owner, friend)
  await lab.good(follower, "research_follow", { p_researcher: owner.id, p_on: true })
  await lab.good(owner, "research_block", { p_researcher: blocked.id, p_on: true })
  await lab.sql(`update profiles set status = 'suspended' where id = '${suspended.id}'`)
  await lab.sql(`insert into profile_details (user_id, birth_consent_version, phone, avatar_path) values ('${owner.id}', '2026-12-13', '+910000000001', '${owner.id}/00000000-0000-4000-8000-000000000001.webp')`)
  await lab.sql(`insert into birth_charts (user_id, is_self, name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone) values ('${owner.id}', true, 'Olive Private Name', 'female', '${SECRETS.date}', '${SECRETS.time}:12', '${SECRETS.place}', 12.3456, 65.4321, 'Asia/Kolkata')`)
})
afterAll(() => lab?.close())

/** Every kind of viewer and how close they are: -1 sees nothing. */
const viewers = (): [string, Who, number][] => [
  ["guest", "guest", 0], ["suspended", suspended, 0], ["blocked", blocked, -1], ["stranger", stranger, 1], ["reader without a profile", reader, 1], ["follower", follower, 1], ["connection", friend, 2],
  ["moderator", moderator, 1], ["editor", editor, 1], ["admin", admin, 1], ["super admin", boss, 1], ["owner", owner, 3],
]
const RANK = { public: 0, members: 1, connections: 2, private: 3 } as const
type Audience = keyof typeof RANK
const AUDIENCES = Object.keys(RANK) as Audience[]

describe("tables and functions", () => {
  it("no Connect table can be read or written by anyone, not even with the server's key", async () => {
    const tables = (await lab.sql<{ t: string }>("select tablename as t from pg_tables where schemaname = 'public' and tablename like 'connect%'")).map((r) => r.t)
    expect(tables.length).toBe(9)
    for (const t of [...tables, "researchers"]) {
      for (const [key, token] of [[PUBLISHABLE_KEY, null], [PUBLISHABLE_KEY, lab.local.token(boss, "aal2")], [SECRET_KEY, null]] as const)
        expect((await fetch(`${lab.local.url}/rest/v1/${t}?select=*`, { headers: { apikey: key, ...(token ? { authorization: `Bearer ${token}` } : {}) } })).status, t).toBe(403)
      expect((await lab.sql(`select relrowsecurity as on from pg_class where oid = 'public.${t}'::regclass`))[0].on, t).toBe(true)
    }
  })
  it("guests can call four functions; helpers and the server's functions are closed to people", async () => {
    const names = (who: string) => lab.sql<{ f: string }>(`select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where p.proname like 'connect%' and n.nspname = 'public' and has_function_privilege('${who}', p.oid, 'execute') order by 1`).then((r) => r.map((x) => x.f))
    expect(await names("anon")).toEqual(["connect_people", "connect_person", "connect_project", "connect_projects"])
    const member = await names("authenticated")
    expect(member).not.toContain("connect_image")
    expect(member).not.toContain("connect_cover_set")
    expect(await names("service_role")).toEqual(["connect_cover_set", "connect_image"])
    expect(await lab.sql("select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname like 'connect%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))")).toEqual([])
  })
  it("a suspended account can do nothing here except read its standing and appeal", async () => {
    const id = stranger.id
    const actions: [string, object][] = [
      ["connect_join", { p_name: "Again", p_kind: "student" }], ["connect_profile_save", { p: lab.profile("X") }], ["connect_birth_save", { p: closed }], ["connect_request", { p_user: id }], ["connect_answer", { p_user: id, p_accept: true }],
      ["connect_remove", { p_user: id }], ["connect_network", { p_view: "connections" }], ["connect_lists", { p_slug: owner.slug, p_view: "followers" }], ["connect_endorse", { p_user: id, p_skill: "x", p_on: true }], ["connect_endorsement_hide", { p_endorser: id, p_skill: "x" }],
      ["connect_bell", {}], ["connect_notifications", {}], ["connect_notification_read", {}], ["connect_mute", { p_muted: [] }], ["connect_credential_add", { p: {} }], ["connect_credential_remove", { p_id: id }], ["connect_suggest", {}], ["connect_projects_mine", {}],
      ["connect_project_save", { p_id: null, p: {}, p_submit: false }], ["connect_project_apply", { p_id: id, p_role: null, p_note: null }], ["connect_project_leave", { p_id: id }], ["connect_project_reply", { p_id: id, p_accept: false }], ["connect_project_delete", { p_id: id }],
    ]
    for (const [fn, args] of actions) { await lab.refused(suspended, fn, args); await lab.refused("guest", fn, args) }
    expect(await lab.good(suspended, "connect_me")).toBeNull()
  })
})

describe("a profile and its sections", () => {
  it("starts private, even for someone who only signed up, and joining doesn't make anyone an author", async () => {
    const fresh = await lab.local.createUser("fresh@kalyan.test")
    const slug = await lab.good(fresh, "connect_join", { p_name: "Fresh Person", p_kind: "student" })
    for (const [name, who] of viewers()) expect(await lab.person(who, slug), name).toBeNull()
    expect((await lab.person(fresh, slug)).audience).toBe("private")
    expect(await lab.sql(`select role from user_roles where user_id = '${fresh.id}'`)).toEqual([{ role: "user" }])
    await lab.good(fresh, "research_join", { p_name: "Other Name" })
    expect((await lab.sql(`select terms_accepted_at is not null as t, name from researchers where user_id = '${fresh.id}'`))[0]).toEqual({ t: true, name: "Fresh Person" })
  })
  it("opens to exactly its audience", async () => {
    for (const audience of AUDIENCES) {
      await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { audience }) })
      for (const [name, who, level] of viewers()) {
        const seen = await lab.person(who, owner.slug)
        expect(!!seen, `${name} / ${audience}`).toBe(level >= RANK[audience])
        // The older Research functions agree.
        expect(!!(await lab.good(who, "research_person", { p_slug: owner.slug })), `${name} / ${audience}`).toBe(level >= RANK[audience])
        if (who === owner) continue
        const listed = (await lab.good(who, "connect_people", { p: { q: "olive owner" } })).total
        expect(listed, `${name} / ${audience} / search`).toBe(level >= RANK[audience] ? 1 : 0)
      }
    }
  })
  it("shows each section only to its own audience, in the page, in the list and in the older functions", async () => {
    const sections: Record<string, string[]> = {
      about: ["Olive Owner biography"], fields: ["Lantern Method", "Tide Tables", "jaimini"], skills: ["Chart Reading"], education: ["Course One"], experience: ["Harbour\""], affiliations: ["Harbour Society"],
      location: ["Testville", "Testland"], languages: ["\"hi\""], links: ["example.test"],
    }
    for (const [section, marks] of Object.entries(sections)) {
      for (const audience of ["members", "connections", "private"] as const) {
        await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { privacy: { [section]: audience } }) })
        for (const [name, who, level] of viewers()) {
          if (level < 0) continue
          const text = JSON.stringify(await lab.person(who, owner.slug))
          for (const mark of marks) expect(text.includes(mark), `${section} / ${audience} / ${name} / ${mark}`).toBe(level >= RANK[audience])
          if (level < RANK[audience]) {
            const others = [await lab.call(who, "connect_people", { p: { q: "olive owner" } }), await lab.call(who, "research_people", { p: { q: "olive owner" } }), await lab.call(who, "research_person", { p_slug: owner.slug })].map((r) => r.raw).join()
            for (const mark of marks) expect(others.includes(mark), `${section} / ${audience} / ${name} / lists`).toBe(false)
          }
        }
      }
    }
  })
  it("a hidden section can't be found out by searching for it", async () => {
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { city: "Uniqueport", languages: ["sa"], systems: ["nadi"], expertise: ["Quillwork"], interests: ["Moss"], skills: ["Juggling"], affiliation: "Zephyr House", privacy: { location: "connections", languages: "connections", fields: "connections", skills: "connections", affiliations: "connections" } }) })
    const asks = [{ place: "uniqueport" }, { language: "sa" }, { system: "nadi" }, { field: "quillwork" }, { interest: "moss" }, { field: "juggling" }, { q: "juggling" }, { q: "quillwork" }, { q: "zephyr" }]
    for (const p of asks) {
      for (const who of ["guest", stranger, follower, admin] as Who[]) expect((await lab.good(who, "connect_people", { p })).total, JSON.stringify(p)).toBe(0)
      expect((await lab.good(friend, "connect_people", { p })).total, JSON.stringify(p)).toBe(1)
    }
    for (const q of ["quillwork", "zephyr"]) expect((await lab.good(stranger, "research_people", { p: { q } })).total).toBe(0)
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner") })
  })
  it("keeps photos private until shared, and never tells anyone where a file is", async () => {
    const path = `${owner.id}/00000000-0000-4000-8000-000000000001.webp`
    const image = (viewer: User | null) => lab.good("server", "connect_image", { p_slug: owner.slug, p_kind: "photo", p_viewer: viewer?.id ?? null })
    expect((await lab.person(friend, owner.slug)).photo).toBeNull()
    expect([await image(null), await image(stranger), await image(friend)]).toEqual([null, null, null])
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { privacy: { photo: "connections" } }) })
    expect([await image(null), await image(stranger), await image(blocked), await image(friend)]).toEqual([null, null, null, path])
    expect((await lab.call(friend, "connect_person", { p_slug: owner.slug })).raw).not.toContain(".webp")
    for (const who of [stranger, boss]) await lab.refused(who, "connect_image", { p_slug: owner.slug, p_kind: "photo" })
  })
  it("accepts only web addresses as links, also from the older function, and only known sections", async () => {
    const bad = [{ label: "x", url: "javascript:alert(1)" }]
    expect((await lab.call(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { links: bad }) })).code).toBe("23514")
    expect((await lab.call(owner, "research_profile_save", { p: { ...lab.profile("Olive Owner"), links: bad, isPublic: true } })).code).toBe("23514")
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { privacy: { about: "everyone", nonsense: "public", links: "members" } }) })
    expect((await lab.good(owner, "connect_me")).profile.privacy).toEqual({ links: "members" })
  })
  it("one person can't change another's profile: there is no way to name one", async () => {
    await lab.good(stranger, "connect_profile_save", { p: { ...lab.profile("Sam Stranger"), user_id: owner.id, slug: owner.slug, restricted_at: null, identity_verified_at: "2020-01-01" } })
    expect((await lab.person(owner, owner.slug)).name).toBe("Olive Owner")
    expect((await lab.person(stranger, stranger.slug)).marks.identity).toBe(false)
  })
})

describe("birth details", () => {
  const all = [...Object.values(SECRETS), "Olive Private Name", "12.3456", "65.4321", "+910000000001", "04:37:12"]
  /** Everything a viewer can ask for that could mention the owner. */
  const everything = async (who: Who) => {
    const calls: [string, object][] = [
      ["connect_person", { p_slug: owner.slug }], ["connect_people", { p: {} }], ["connect_projects", { p: {} }], ["research_person", { p_slug: owner.slug }], ["research_people", { p: {} }], ["connect_me", {}], ["connect_suggest", {}],
      ["connect_network", { p_view: "connections" }], ["connect_network", { p_view: "following" }], ["connect_network", { p_view: "received" }], ["connect_lists", { p_slug: owner.slug, p_view: "connections" }], ["connect_notifications", {}], ["connect_case", { p_user: owner.id }],
      ["research_people_admin", { p_q: "olive" }], ["connect_credential_list", { p_status: "all" }], ["connect_appeal_list", { p_status: "all" }], ["research_audit", {}],
    ]
    return (await Promise.all(calls.map(([fn, args]) => lab.call(who, fn, args)))).map((r) => r.raw).join("\n")
  }

  it("never appear in any answer to anyone while nothing is shared", async () => {
    for (const audience of ["public", "members", "connections"] as const) {
      await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { audience }) })
      for (const [name, who] of viewers()) {
        const text = await everything(who)
        for (const secret of all) expect(text.includes(secret), `${name} / ${audience} / ${secret}`).toBe(false)
        expect((await lab.person(who, owner.slug))?.birth ?? null).toBeNull()
      }
    }
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner") })
  })
  it("each permission opens its own detail, to its own audience, and nothing else", async () => {
    const shape = { date: SECRETS.date, time: SECRETS.time, place: SECRETS.place, chart: SIGNS, placements: { Moon: 1 } }
    for (const key of Object.keys(shape) as (keyof typeof shape)[]) {
      for (const audience of ["public", "members", "connections"] as const) {
        await birth({ [key]: audience, show: ["Moon"] })
        for (const [name, who, level] of viewers()) {
          if (level < 0) continue
          expect((await lab.person(who, owner.slug)).birth, `${key} / ${audience} / ${name}`).toEqual(level >= RANK[audience] ? { [key]: shape[key] } : null)
          const text = await everything(who)
          for (const [other, secret] of Object.entries(SECRETS)) if (other !== key || level < RANK[audience]) expect(text.includes(secret), `${key} / ${audience} / ${name} / ${other}`).toBe(false)
          for (const secret of ["Olive Private Name", "12.3456", "65.4321", "04:37:12"]) expect(text.includes(secret)).toBe(false)
        }
      }
    }
  })
  it("a profile that is closed keeps birth details closed, whatever their own setting says", async () => {
    await birth({ date: "public", chart: "public" })
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { audience: "connections" }) })
    for (const who of ["guest", stranger, follower, admin] as Who[]) expect(await lab.person(who, owner.slug)).toBeNull()
    expect((await lab.person(friend, owner.slug)).birth.date).toBe(SECRETS.date)
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner") })
  })
  it("can be taken back at any time, and the stored chart goes with them", async () => {
    await birth({ date: "public", chart: "public" })
    expect((await lab.person("guest", owner.slug)).birth.date).toBe(SECRETS.date)
    await birth({})
    expect((await lab.person("guest", owner.slug)).birth).toBeNull()
    expect(await lab.sql(`select 1 from connect_birth where user_id = '${owner.id}'`)).toEqual([])
  })
  it("a chart disappears when the birth details behind it change, and everything does when they are deleted", async () => {
    await birth({ place: "public", chart: "public" })
    await lab.sql(`update birth_charts set birth_time = '05:00' where user_id = '${owner.id}'`)
    expect((await lab.person("guest", owner.slug)).birth).toEqual({ place: SECRETS.place })
    expect((await lab.good(owner, "connect_me")).birth.current).toBe(false)
    await lab.sql(`update birth_charts set birth_time = '${SECRETS.time}:12' where user_id = '${owner.id}'`)
    await birth({ place: "public", chart: "public" })
    const [row] = await lab.sql(`delete from birth_charts where user_id = '${owner.id}' returning *`)
    expect((await lab.person("guest", owner.slug)).birth).toBeNull()
    expect(await lab.sql(`select 1 from connect_birth where user_id = '${owner.id}'`)).toEqual([])
    expect((await lab.call(owner, "connect_birth_save", { p: { ...closed, date: "public" } })).message).toMatch(/Add your birth details/)
    await lab.sql(`insert into birth_charts (user_id, is_self, name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone) values ('${row.user_id}', true, 'Olive Private Name', 'female', '${SECRETS.date}', '${SECRETS.time}:12', '${SECRETS.place}', 12.3456, 65.4321, 'Asia/Kolkata')`)
  })
  it("a chart holds signs only: anything else is refused", async () => {
    for (const signs of [{ ...SIGNS, Sun: 12 }, { ...SIGNS, Sun: "<b>" }, { Sun: 1 }, null]) expect((await lab.call(owner, "connect_birth_save", { p: { ...closed, chart: "public", signs } })).code, JSON.stringify(signs)).toBe("P0001")
    await birth({ chart: "public", signs: { ...SIGNS, Note: "extra" } })
    expect((await lab.person("guest", owner.slug)).birth.chart).toEqual(SIGNS)
    expect((await lab.call(owner, "connect_birth_save", { p: { ...closed, date: "everyone" } })).data).toBeNull()
    await birth({})
  })
})

describe("following and connecting", () => {
  it("requests: send, accept, decline, take back; only the two people are involved", async () => {
    const [a, b, c] = [await lab.member("Ada One"), await lab.member("Ben Two"), await lab.member("Cy Three")]
    const relation = async (x: Member, y: Member) => (await lab.person(x, y.slug)).relation
    await lab.good(a, "connect_request", { p_user: b.id })
    expect([await relation(a, b), await relation(b, a), await relation(c, a)]).toEqual(["sent", "received", "none"])
    expect((await lab.notes(b)).map((n) => [n.kind, n.title, n.href])).toEqual([["connect_request", "Ada One", "/network/requests"]])
    // Neither the sender nor somebody else can accept it.
    for (const who of [a, c]) expect((await lab.call(who, "connect_answer", { p_user: a.id, p_accept: true })).code).toBe("P0001")
    expect((await lab.call(a, "connect_answer", { p_user: b.id, p_accept: true })).code).toBe("P0001")
    await lab.good(a, "connect_remove", { p_user: b.id })
    expect(await relation(b, a)).toBe("none")
    expect(await lab.notes(b)).toEqual([])
    await lab.good(a, "connect_request", { p_user: b.id })
    await lab.good(b, "connect_answer", { p_user: a.id, p_accept: true })
    expect([await relation(a, b), await relation(b, a)]).toEqual(["connected", "connected"])
    expect((await lab.notes(a))[0]).toMatchObject({ kind: "connect_accepted", title: "Ben Two", href: `/people/${b.slug}` })
    expect((await lab.good(a, "connect_network", { p_view: "connections" })).items.map((x: any) => x.name)).toEqual(["Ben Two"])
    await lab.good(b, "connect_remove", { p_user: a.id })
    expect(await relation(a, b)).toBe("none")
  })
  it("a declined request can't be repeated for a month, taken back to try again, or recognised as declined", async () => {
    const [a, b] = [await lab.member("Dee Asks"), await lab.member("Eli Declines")]
    await lab.good(a, "connect_request", { p_user: b.id })
    await lab.good(b, "connect_answer", { p_user: a.id, p_accept: false })
    expect((await lab.person(a, b.slug)).relation).toBe("none")
    await lab.good(a, "connect_remove", { p_user: b.id })
    const declined = await lab.call(a, "connect_request", { p_user: b.id })
    const closedTo = await lab.call(a, "connect_request", { p_user: hidden.id })
    expect([declined.code, declined.message]).toEqual([closedTo.code, closedTo.message])
    await lab.sql(`update connect_connections set answered_at = now() - interval '31 days' where requester_id = '${a.id}'`)
    await lab.good(a, "connect_request", { p_user: b.id })
    // The other person may change their mind at any time.
    await lab.good(b, "connect_request", { p_user: a.id })
    expect((await lab.person(a, b.slug)).relation).toBe("connected")
  })
  it("needs a visible profile, and respects people who don't take requests", async () => {
    expect((await lab.call(reader, "connect_request", { p_user: owner.id })).message).toMatch(/Create your professional profile/)
    expect((await lab.call(hidden, "connect_request", { p_user: owner.id })).message).toMatch(/private/)
    const shy = await lab.member("Shy Person", { allowConnect: false, allowFollow: false })
    expect((await lab.call(stranger, "connect_request", { p_user: shy.id })).code).toBe("P0001")
    expect((await lab.call(stranger, "research_follow", { p_researcher: shy.id, p_on: true })).code).toBe("P0001")
    expect((await lab.call(stranger, "connect_request", { p_user: stranger.id })).code).toBe("P0001")
    for (const target of [hidden, suspended]) {
      expect((await lab.call(stranger, "connect_request", { p_user: target.id })).code).toBe("P0001")
      expect((await lab.call(stranger, "research_follow", { p_researcher: target.id, p_on: true })).code).toBe("P0001")
    }
  })
  it("a request shows a closed sender's name, not their profile", async () => {
    const quiet = await lab.member("Quiet Sender", { audience: "connections" })
    const other = await lab.member("Receiving Person")
    await lab.good(quiet, "connect_request", { p_user: other.id })
    const reply = await lab.call(other, "connect_network", { p_view: "received" })
    expect(reply.data.items[0]).toMatchObject({ name: "Quiet Sender", slug: null, headline: "Quiet Sender headline" })
    expect(reply.raw).not.toContain("Testville")
    expect(await lab.person(other, quiet.slug)).toBeNull()
    await lab.good(other, "connect_answer", { p_user: quiet.id, p_accept: true })
    expect((await lab.person(other, quiet.slug)).city).toBe("Testville")
  })
  it("a block ends the connection, follows, requests and notifications, and hides the profile", async () => {
    const [a, b] = [await lab.member("Gil Blocks"), await lab.member("Hal Gone")]
    await lab.connect(a, b)
    await lab.good(b, "research_follow", { p_researcher: a.id, p_on: true })
    expect((await lab.notes(a)).length).toBeGreaterThan(0)
    await lab.good(a, "research_block", { p_researcher: b.id, p_on: true })
    expect(await lab.notes(a)).toEqual([])
    expect(await lab.person(b, a.slug)).toBeNull()
    expect(await lab.sql(`select 1 from connect_connections where '${a.id}' in (requester_id, addressee_id) union all select 1 from research_follows where researcher_id = '${a.id}'`)).toEqual([])
    expect((await lab.call(b, "connect_request", { p_user: a.id })).code).toBe("P0001")
    expect((await lab.call(b, "research_follow", { p_researcher: a.id, p_on: true })).code).toBe("P0001")
    expect((await lab.call(a, "connect_request", { p_user: b.id })).code).toBe("P0001")
    expect((await lab.good(a, "connect_people", { p: { q: "hal gone" } })).total).toBe(0)
    expect((await lab.good(a, "connect_network", { p_view: "blocked" })).items.map((x: any) => x.name)).toEqual(["Hal Gone"])
    expect((await lab.good(b, "connect_network", { p_view: "blocked" })).items).toEqual([])
    await lab.good(a, "research_block", { p_researcher: b.id, p_on: false })
    expect((await lab.person(b, a.slug)).relation).toBe("none")
  })
  it("lists and mutual connections follow the owner's choice", async () => {
    const [hub, x, y] = [await lab.member("Hub Person"), await lab.member("Xan Peer"), await lab.member("Yul Peer")]
    await lab.connect(hub, x)
    await lab.connect(hub, y)
    expect((await lab.person(x, y.slug)).mutual.map((m: any) => m.name)).toEqual(["Hub Person"])
    expect((await lab.person(stranger, y.slug)).mutual).toEqual([])
    expect(await lab.good(x, "connect_lists", { p_slug: hub.slug, p_view: "connections" })).toBeNull()
    expect((await lab.person(x, hub.slug)).connections).toBeNull()
    await lab.good(hub, "connect_profile_save", { p: lab.profile("Hub Person", { privacy: { network: "connections" } }) })
    expect((await lab.good(x, "connect_lists", { p_slug: hub.slug, p_view: "connections" })).items.map((p: any) => p.name)).toEqual(["Xan Peer", "Yul Peer"])
    expect(await lab.good(stranger, "connect_lists", { p_slug: hub.slug, p_view: "connections" })).toBeNull()
    await lab.good(y, "connect_profile_save", { p: lab.profile("Yul Peer", { audience: "private", privacy: { mutual: "private" } }) })
    expect((await lab.good(x, "connect_lists", { p_slug: hub.slug, p_view: "connections" })).items.map((p: any) => p.name)).toEqual(["Xan Peer"])
  })
  it("finds people by type, system, field, interest, language and place, and suggests with a reason", async () => {
    const teacher = await lab.member("Tia Teacher", { kind: "teacher", systems: ["kp"], expertise: ["Rare Glass"], interests: ["Old Clocks"], languages: ["ta"], city: "Madurai Test", country: "Nowhere" })
    for (const p of [{ kind: "teacher" }, { system: "kp" }, { field: "rare glass" }, { interest: "old clocks" }, { language: "ta" }, { place: "madurai" }, { q: "tia", kind: "teacher", system: "kp" }])
      expect((await lab.good("guest", "connect_people", { p })).items.map((x: any) => x.name), JSON.stringify(p)).toEqual(["Tia Teacher"])
    expect((await lab.good("guest", "connect_people", { p: { kind: "student", system: "kp" } })).total).toBe(0)
    const seeker = await lab.member("Uma Seeker", { systems: ["kp"], expertise: [], interests: ["old clocks"], country: "Nowhere" })
    const suggested = (await lab.good(seeker, "connect_suggest")).people.find((x: any) => x.name === "Tia Teacher")
    expect(suggested.why).toEqual({ mutual: 0, coauthor: false, systems: ["kp"], topics: ["old clocks"], place: true })
    await lab.good(teacher, "connect_profile_save", { p: lab.profile("Tia Teacher", { systems: ["kp"], interests: ["Old Clocks"], country: "Nowhere", privacy: { fields: "private", location: "private" } }) })
    expect((await lab.good(seeker, "connect_suggest")).people.map((x: any) => x.name)).not.toContain("Tia Teacher")
  })
})

describe("notifications", () => {
  it("belong to one person, can be read one by one or all at once, and can be muted by topic", async () => {
    const [a, b, c] = [await lab.member("Noa Notes"), await lab.member("Pia Follows"), await lab.member("Quin Follows", { audience: "private" })]
    await lab.good(b, "research_follow", { p_researcher: a.id, p_on: true })
    await lab.good(c, "research_follow", { p_researcher: a.id, p_on: true })
    const items = await lab.notes(a)
    // A follower who shows nobody their profile isn't named.
    expect(items.map((n) => [n.title, n.href])).toEqual([["A reader", "/network/followers"], ["Pia Follows", `/people/${b.slug}`]])
    expect((await lab.good(a, "connect_bell")).unread).toBe(2)
    await lab.good(b, "connect_notification_read", { p_id: items[0].id })
    expect((await lab.good(a, "connect_bell")).unread).toBe(2)
    await lab.good(a, "connect_notification_read", { p_id: items[0].id })
    expect((await lab.good(a, "connect_notifications", { p_unread: true })).items.map((n: any) => n.id)).toEqual([items[1].id])
    await lab.good(a, "connect_notification_read", { p_id: items[0].id, p_read: false })
    await lab.good(a, "connect_notification_read")
    expect((await lab.good(a, "connect_bell")).unread).toBe(0)
    // Following again the same day doesn't ring twice; unfollowing takes the notification along.
    await lab.good(b, "research_follow", { p_researcher: a.id, p_on: false })
    await lab.good(b, "research_follow", { p_researcher: a.id, p_on: true })
    expect((await lab.notes(a)).map((n) => n.title)).toEqual(["A reader"])
    await lab.good(a, "connect_mute", { p_muted: ["connections"] })
    await lab.good(b, "connect_request", { p_user: a.id })
    expect((await lab.good(a, "connect_bell")).unread).toBe(0)
    expect((await lab.call(a, "connect_mute", { p_muted: ["decisions"] })).code).toBe("23514")
  })
  it("tell connections about a new affiliation once a day, if they may see it", async () => {
    const [a, b] = [await lab.member("Rae Moves"), await lab.member("Sky Hears")]
    await lab.connect(a, b)
    const news = async () => (await lab.notes(b)).filter((n) => n.kind === "profile_update").length
    await lab.good(a, "connect_profile_save", { p: lab.profile("Rae Moves", { affiliation: "Hidden Place", privacy: { affiliations: "private" } }) })
    expect(await news()).toBe(0)
    for (const affiliation of ["New Place", "Newer Place"]) await lab.good(a, "connect_profile_save", { p: lab.profile("Rae Moves", { affiliation }) })
    expect(await news()).toBe(1)
  })
})
