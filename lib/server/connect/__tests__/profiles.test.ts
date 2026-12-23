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
  ["guest", "guest", 0], ["suspended", suspended, 0], ["blocked", blocked, -1], ["stranger", stranger, 1], ["reader without a profile", reader, 1], ["follower", follower, 2], ["mutual follower", friend, 2],
  ["moderator", moderator, 1], ["editor", editor, 1], ["admin", admin, 1], ["super admin", boss, 1], ["owner", owner, 3],
]
const RANK = { public: 0, members: 1, followers: 2, private: 3 } as const
/** A whole profile can be for everyone, members or nobody; "followers" is for its parts. */
const AUDIENCES = ["public", "members", "private"] as const

describe("tables and functions", () => {
  it("no Connect table can be read or written by anyone, not even with the server's key", async () => {
    const tables = (await lab.sql<{ t: string }>("select tablename as t from pg_tables where schemaname = 'public' and tablename like 'connect%'")).map((r) => r.t)
    expect(tables).not.toContain("connect_connections")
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
      ["connect_join", { p_name: "Again", p_kind: "student" }], ["connect_profile_save", { p: lab.profile("X") }], ["connect_birth_save", { p: closed }], ["connect_follow", { p_user: id, p_on: true }], ["connect_follower_remove", { p_user: id }],
      ["connect_username_set", { p_slug: "someone-new" }], ["connect_audience_set", { p_audience: "public" }], ["connect_preview", { p_level: 0 }], ["connect_network", { p_view: "followers" }], ["connect_lists", { p_slug: owner.slug, p_view: "followers" }], ["connect_endorse", { p_user: id, p_skill: "x", p_on: true }], ["connect_endorsement_hide", { p_endorser: id, p_skill: "x" }],
      ["connect_bell", {}], ["connect_notifications", {}], ["connect_notification_read", {}], ["connect_mute", { p_muted: [] }], ["connect_credential_add", { p: {} }], ["connect_credential_remove", { p_id: id }], ["connect_suggest", {}], ["connect_projects_mine", {}],
      ["connect_project_save", { p_id: null, p: {}, p_submit: false }], ["connect_project_apply", { p_id: id, p_role: null, p_note: null }], ["connect_project_leave", { p_id: id }], ["connect_project_reply", { p_id: id, p_accept: false }], ["connect_project_delete", { p_id: id }],
    ]
    for (const [fn, args] of actions) { await lab.refused(suspended, fn, args); await lab.refused("guest", fn, args) }
    expect(await lab.good(suspended, "connect_me")).toBeNull()
  })
})

describe("a profile and its sections", () => {
  it("starts open to everyone with its birth details private, and joining doesn't make anyone an author", async () => {
    const fresh = await lab.local.createUser("fresh@kalyan.test")
    const slug = await lab.good(fresh, "connect_join", { p_name: "Fresh Person", p_kind: "student" })
    for (const [name, who] of viewers()) expect((await lab.person(who, slug))?.birth, name).toBeNull()
    expect((await lab.person(fresh, slug)).audience).toBe("public")
    // Its owner can still close it.
    await lab.good(fresh, "connect_audience_set", { p_audience: "private" })
    for (const [name, who] of viewers()) expect(await lab.person(who, slug), name).toBeNull()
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
    expect((await lab.call(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { audience: "followers" }) })).code).toBe("P0001")
    expect((await lab.call(owner, "connect_audience_set", { p_audience: "followers" })).code).toBe("P0001")
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner") })
  })
  it("shows each section only to its own audience, in the page, in the list and in the older functions", async () => {
    const sections: Record<string, string[]> = {
      about: ["Olive Owner biography"], fields: ["Lantern Method", "Tide Tables", "jaimini"], skills: ["Chart Reading"], education: ["Course One"], experience: ["Harbour\""], affiliations: ["Harbour Society"],
      location: ["Testville", "Testland"], languages: ["\"hi\""], links: ["example.test"],
    }
    for (const [section, marks] of Object.entries(sections)) {
      for (const audience of ["members", "followers", "private"] as const) {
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
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { city: "Uniqueport", languages: ["sa"], systems: ["nadi"], expertise: ["Quillwork"], interests: ["Moss"], skills: ["Juggling"], affiliation: "Zephyr House", privacy: { location: "followers", languages: "followers", fields: "followers", skills: "followers", affiliations: "followers" } }) })
    const asks = [{ place: "uniqueport" }, { language: "sa" }, { system: "nadi" }, { field: "quillwork" }, { interest: "moss" }, { field: "juggling" }, { q: "juggling" }, { q: "quillwork" }, { q: "zephyr" }]
    for (const p of asks) {
      for (const who of ["guest", stranger, reader, admin] as Who[]) expect((await lab.good(who, "connect_people", { p })).total, JSON.stringify(p)).toBe(0)
      for (const who of [friend, follower]) expect((await lab.good(who, "connect_people", { p })).total, JSON.stringify(p)).toBe(1)
    }
    for (const q of ["quillwork", "zephyr"]) expect((await lab.good(stranger, "research_people", { p: { q } })).total).toBe(0)
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner") })
  })
  it("shows the photo with the profile until its owner narrows it, and never tells anyone where a file is", async () => {
    const path = `${owner.id}/00000000-0000-4000-8000-000000000001.webp`
    const image = (viewer: User | null) => lab.good("server", "connect_image", { p_slug: owner.slug, p_kind: "photo", p_viewer: viewer?.id ?? null })
    expect((await lab.person(stranger, owner.slug)).photo).toMatch(/^[0-9a-f]+$/)
    expect([await image(null), await image(stranger), await image(blocked)]).toEqual([path, path, null])
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { privacy: { photo: "private" } }) })
    expect((await lab.person(friend, owner.slug)).photo).toBeNull()
    expect([await image(null), await image(stranger), await image(friend)]).toEqual([null, null, null])
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { privacy: { photo: "followers" } }) })
    expect([await image(null), await image(stranger), await image(blocked), await image(friend), await image(follower)]).toEqual([null, null, null, path, path])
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
      ["connect_network", { p_view: "followers" }], ["connect_network", { p_view: "following" }], ["connect_network", { p_view: "mutual" }], ["connect_lists", { p_slug: owner.slug, p_view: "followers" }], ["connect_preview", { p_level: 2 }], ["connect_notifications", {}], ["connect_case", { p_user: owner.id }],
      ["research_people_admin", { p_q: "olive" }], ["connect_credential_list", { p_status: "all" }], ["connect_appeal_list", { p_status: "all" }], ["research_audit", {}],
    ]
    return (await Promise.all(calls.map(([fn, args]) => lab.call(who, fn, args)))).map((r) => r.raw).join("\n")
  }

  it("never appear in any answer to anyone while nothing is shared", async () => {
    for (const audience of ["public", "members"] as const) {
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
      for (const audience of ["public", "followers"] as const) {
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
    // "Members" isn't a choice for birth details: only everyone, followers or nobody.
    expect((await lab.call(owner, "connect_birth_save", { p: { ...closed, date: "members" } })).code).toBe("P0001")
    await birth({})
  })
  it("a profile that is closed keeps birth details closed, whatever their own setting says", async () => {
    await birth({ date: "public", chart: "public" })
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { audience: "members" }) })
    expect(await lab.person("guest", owner.slug)).toBeNull()
    expect((await lab.person(stranger, owner.slug)).birth.date).toBe(SECRETS.date)
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { audience: "private" }) })
    for (const who of ["guest", stranger, follower, friend, admin] as Who[]) expect(await lab.person(who, owner.slug)).toBeNull()
    expect(JSON.stringify(await lab.good(follower, "connect_network", { p_view: "following" }))).not.toContain(SECRETS.date)
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner") })
    await birth({})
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
    expect((await lab.call(owner, "connect_birth_save", { p: { ...closed, date: "everyone" } })).code).toBe("P0001")
    await birth({})
  })
})

describe("following", () => {
  it("is stored once, counted right on both profiles, and never doubled or self-made", async () => {
    const [a, b, c] = [await lab.member("Ada One"), await lab.member("Ben Two"), await lab.member("Cy Three")]
    const rows = async () => (await lab.sql(`select count(*)::int as n from research_follows where follower_id = '${a.id}' and researcher_id = '${b.id}'`))[0].n
    expect(await lab.good(a, "connect_follow", { p_user: b.id, p_on: true })).toEqual({ following: true, followsYou: false, followers: 1 })
    // Twice, or at the same time from two tabs: still one row and one count.
    const twice = await Promise.all([lab.good(a, "connect_follow", { p_user: b.id, p_on: true }), lab.good(a, "research_follow", { p_researcher: b.id, p_on: true })])
    expect(twice[0]).toEqual({ following: true, followsYou: false, followers: 1 })
    expect(await rows()).toBe(1)
    expect(await lab.person(a, b.slug)).toMatchObject({ following: true, followsYou: false, followers: 1 })
    expect(await lab.person(b, a.slug)).toMatchObject({ following: false, followsYou: true, followingCount: 1 })
    expect(await lab.person(c, b.slug)).toMatchObject({ following: false, followsYou: false, followers: 1 })
    expect((await lab.notes(b)).map((n) => [n.kind, n.title, n.href])).toEqual([["follower", "Ada One", `/${a.slug}`]])
    // Following back makes them mutual, on both sides.
    expect(await lab.good(b, "connect_follow", { p_user: a.id, p_on: true })).toEqual({ following: true, followsYou: true, followers: 1 })
    expect(await lab.person(a, b.slug)).toMatchObject({ following: true, followsYou: true })
    expect((await lab.good(a, "connect_network", { p_view: "mutual" })).items.map((x: any) => x.name)).toEqual(["Ben Two"])
    expect((await lab.good(a, "connect_network", { p_view: "followers" })).items[0]).toMatchObject({ name: "Ben Two", following: true, followsYou: true })
    for (const who of [a, b]) expect((await lab.call(who, "connect_follow", { p_user: who.id, p_on: true })).code).toBe("P0001")
    // Unfollowing twice is harmless; it says nothing to the other person and takes the old note away.
    for (let i = 0; i < 2; i++) expect(await lab.good(a, "connect_follow", { p_user: b.id, p_on: false })).toEqual({ following: false, followsYou: true, followers: 0 })
    expect(await rows()).toBe(0)
    expect(await lab.notes(b)).toEqual([])
    expect(await lab.person(b, a.slug)).toMatchObject({ followsYou: false, followingCount: 0 })
    expect((await lab.good(b, "connect_network", { p_view: "mutual" })).items).toEqual([])
  })
  it("isn't possible to closed, suspended, blocking or unwilling people, or by a restricted profile", async () => {
    const shy = await lab.member("Shy Person", { allowFollow: false })
    for (const target of [shy, hidden, suspended]) expect((await lab.call(stranger, "connect_follow", { p_user: target.id, p_on: true })).code).toBe("P0001")
    expect((await lab.call(blocked, "connect_follow", { p_user: owner.id, p_on: true })).code).toBe("P0001")
    await lab.refused("guest", "connect_follow", { p_user: owner.id, p_on: true })
    // Someone without a profile of their own may follow.
    expect(await lab.good(reader, "connect_follow", { p_user: stranger.id, p_on: true })).toMatchObject({ following: true })
    await lab.good(reader, "connect_follow", { p_user: stranger.id, p_on: false })
  })
  it("a follower who hides their profile is listed without a name, and can be removed without being told", async () => {
    const quiet = await lab.member("Quiet Follower", { audience: "private" })
    const other = await lab.member("Followed Person")
    await lab.good(quiet, "connect_follow", { p_user: other.id, p_on: true })
    const reply = await lab.call(other, "connect_network", { p_view: "followers" })
    expect(reply.data.items[0]).toMatchObject({ id: quiet.id, name: null, slug: null, headline: null })
    expect(reply.raw).not.toContain("Testville")
    expect(reply.raw).not.toContain("Quiet")
    expect((await lab.notes(other))[0]).toMatchObject({ title: "A reader", href: "/network/followers" })
    await lab.good(other, "connect_follower_remove", { p_user: quiet.id })
    expect((await lab.good(other, "connect_network", { p_view: "followers" })).items).toEqual([])
    expect((await lab.good(quiet, "connect_network", { p_view: "following" })).items).toEqual([])
    expect(await lab.notes(quiet)).toEqual([])
    // Removing somebody who doesn't follow you does nothing.
    await lab.good(other, "connect_follower_remove", { p_user: owner.id })
    expect((await lab.person(follower, owner.slug)).following).toBe(true)
  })
  it("a block ends follows both ways and their notifications, and hides the profile", async () => {
    const [a, b] = [await lab.member("Gil Blocks"), await lab.member("Hal Gone")]
    await lab.connect(a, b)
    expect((await lab.notes(a)).length).toBeGreaterThan(0)
    await lab.good(a, "research_block", { p_researcher: b.id, p_on: true })
    expect(await lab.notes(a)).toEqual([])
    expect(await lab.person(b, a.slug)).toBeNull()
    expect(await lab.sql(`select 1 from research_follows where '${a.id}' in (follower_id, researcher_id)`)).toEqual([])
    expect((await lab.call(b, "connect_follow", { p_user: a.id, p_on: true })).code).toBe("P0001")
    expect((await lab.call(a, "connect_follow", { p_user: b.id, p_on: true })).code).toBe("P0001")
    expect((await lab.good(a, "connect_people", { p: { q: "hal gone" } })).total).toBe(0)
    expect((await lab.good(a, "connect_network", { p_view: "blocked" })).items.map((x: any) => x.name)).toEqual(["Hal Gone"])
    expect((await lab.good(b, "connect_network", { p_view: "blocked" })).items).toEqual([])
    await lab.good(a, "research_block", { p_researcher: b.id, p_on: false })
    expect(await lab.person(b, a.slug)).toMatchObject({ following: false, followsYou: false })
  })
  it("lists and mutual followers follow the owner's choice", async () => {
    const [hub, x, y] = [await lab.member("Hub Person"), await lab.member("Xan Peer"), await lab.member("Yul Peer")]
    await lab.connect(hub, x)
    await lab.connect(hub, y)
    // Mutual: people x follows who follow y.
    expect((await lab.person(x, y.slug)).mutual).toEqual({ count: 1, names: [{ name: "Hub Person", slug: hub.slug }] })
    expect((await lab.person(stranger, y.slug)).mutual).toEqual({ count: 0, names: [] })
    expect((await lab.good(x, "connect_people", { p: { q: "yul peer" } })).items[0]).toMatchObject({ following: false, mutual: 1 })
    // Every signed-in member sees them until the owner says otherwise; a guest never does.
    expect((await lab.good(stranger, "connect_lists", { p_slug: hub.slug, p_view: "followers" })).items.map((p: any) => p.name)).toEqual(["Xan Peer", "Yul Peer"])
    expect((await lab.person(stranger, hub.slug)).lists).toBe(true)
    expect((await lab.person("guest", hub.slug)).lists).toBe(false)
    await lab.good(hub, "connect_profile_save", { p: lab.profile("Hub Person", { privacy: { network: "private" } }) })
    expect(await lab.good(x, "connect_lists", { p_slug: hub.slug, p_view: "followers" })).toBeNull()
    expect((await lab.person(x, hub.slug)).lists).toBe(false)
    await lab.good(hub, "connect_profile_save", { p: lab.profile("Hub Person", { privacy: { network: "followers" } }) })
    expect((await lab.good(x, "connect_lists", { p_slug: hub.slug, p_view: "followers" })).items.map((p: any) => p.name)).toEqual(["Xan Peer", "Yul Peer"])
    expect(await lab.good(stranger, "connect_lists", { p_slug: hub.slug, p_view: "followers" })).toBeNull()
    await lab.good(y, "connect_profile_save", { p: lab.profile("Yul Peer", { audience: "private", privacy: { mutual: "private" } }) })
    expect((await lab.good(x, "connect_lists", { p_slug: hub.slug, p_view: "followers" })).items.map((p: any) => p.name)).toEqual(["Xan Peer"])
  })
  it("finds people by name, username, type, tradition, field, interest, language and place; never ranks by followers", async () => {
    const teacher = await lab.member("Tia Teacher", { kind: "teacher", systems: ["kp"], expertise: ["Rare Glass"], interests: ["Old Clocks"], languages: ["ta"], city: "Madurai Test", region: "Southstate", country: "Nowhere" })
    for (const p of [{ kind: "teacher" }, { system: "kp" }, { field: "rare glass" }, { interest: "old clocks" }, { language: "ta" }, { place: "madurai" }, { place: "southstate" }, { q: "tia", kind: "teacher", system: "kp" }, { q: `@${teacher.slug}` }])
      expect((await lab.good("guest", "connect_people", { p })).items.map((x: any) => x.name), JSON.stringify(p)).toEqual(["Tia Teacher"])
    expect((await lab.good("guest", "connect_people", { p: { kind: "student", system: "kp" } })).total).toBe(0)
    const seeker = await lab.member("Uma Seeker", { systems: ["kp"], expertise: [], interests: ["old clocks"], country: "Nowhere" })
    const suggested = (await lab.good(seeker, "connect_suggest")).people.find((x: any) => x.name === "Tia Teacher")
    expect(suggested.why).toEqual({ mutual: 0, coauthor: false, systems: ["kp"], topics: ["old clocks"], place: true })
    await lab.good(seeker, "connect_follow", { p_user: teacher.id, p_on: true })
    expect((await lab.good(seeker, "connect_suggest")).people.map((x: any) => x.name)).not.toContain("Tia Teacher")
    await lab.good(seeker, "connect_follow", { p_user: teacher.id, p_on: false })
    await lab.good(teacher, "connect_profile_save", { p: lab.profile("Tia Teacher", { systems: ["kp"], interests: ["Old Clocks"], country: "Nowhere", privacy: { fields: "private", location: "private" } }) })
    expect((await lab.good(seeker, "connect_suggest")).people.map((x: any) => x.name)).not.toContain("Tia Teacher")
    // Many followers don't move anyone up: the order is checked profiles first, then by name.
    const [zed] = [await lab.member("Zed Popular", { kind: "author" }), await lab.member("Abe Quiet", { kind: "author" })]
    for (const fan of [friend, follower, stranger, teacher]) await lab.good(fan, "connect_follow", { p_user: zed.id, p_on: true })
    const order = (await lab.good("guest", "connect_people", { p: { kind: "author" } })).items.map((p: any) => p.name).filter((n: string) => n === "Zed Popular" || n === "Abe Quiet")
    expect(order).toEqual(["Abe Quiet", "Zed Popular"])
  })
})

describe("usernames and previews", () => {
  it("a username can be changed; the old one keeps leading to the profile and can't be taken by anyone else", async () => {
    const [mover, other] = [await lab.member("Max Mover"), await lab.member("Nia Other")]
    const old = mover.slug
    expect(await lab.good(mover, "connect_username_set", { p_slug: "max-astro" })).toBe("max-astro")
    expect(await lab.person("guest", old)).toEqual({ moved: "max-astro" })
    expect((await lab.person("guest", "max-astro")).name).toBe("Max Mover")
    for (const taken of [old, "max-astro", stranger.slug, "admin", "kalyan"]) expect((await lab.call(other, "connect_username_set", { p_slug: taken })).message, taken).toMatch(/taken|reserved/)
    for (const bad of ["ab", "Has Space", "-lead", "a--b", "x".repeat(31), "<b>"]) expect((await lab.call(other, "connect_username_set", { p_slug: bad })).code, bad).toBe("P0001")
    // The old name can be taken back by its owner, and a hidden profile doesn't say where it went.
    expect(await lab.good(mover, "connect_username_set", { p_slug: old })).toBe(old)
    expect((await lab.person("guest", "max-astro"))).toEqual({ moved: old })
    await lab.good(mover, "connect_profile_save", { p: lab.profile("Max Mover", { audience: "private" }) })
    expect(await lab.person("guest", "max-astro")).toBeNull()
  })
  it("the owner sees their profile exactly as each kind of visitor would, and nobody else can", async () => {
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { privacy: { about: "followers", location: "members" } }) })
    await birth({ date: "followers" })
    const as = (level: number) => lab.good(owner, "connect_preview", { p_level: level })
    const guest = await as(0), member = await as(1), fan = await as(2)
    expect([guest.biography, guest.city, guest.birth]).toEqual([null, null, null])
    expect([member.biography, member.city, member.birth]).toEqual([null, "Testville", null])
    expect([fan.biography, fan.city, fan.birth]).toEqual(["Olive Owner biography", "Testville", { date: SECRETS.date }])
    for (const p of [guest, member, fan]) expect(p.own).toBe(false)
    // The same as what such a visitor is really sent.
    expect(JSON.stringify(await lab.person(stranger, owner.slug))).not.toContain(SECRETS.date)
    expect((await lab.person(follower, owner.slug)).birth).toEqual({ date: SECRETS.date })
    expect(await lab.good(owner, "connect_preview", { p_level: 3 })).toBeNull()
    // Always the asker's own profile, never somebody else's.
    expect((await lab.good(reader, "connect_preview", { p_level: 2 })).slug).not.toBe(owner.slug)
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner", { audience: "members" }) })
    expect(await as(0)).toEqual({ hidden: true })
    await lab.good(owner, "connect_profile_save", { p: lab.profile("Olive Owner") })
    await birth({})
  })
})

describe("live updates", () => {
  it("announce a follow to both people and a notification to its reader, with no data in the message", async () => {
    // Realtime's send() as on Supabase, recording instead of broadcasting.
    await lab.local.pg.exec(`create schema if not exists realtime; create table if not exists public.sent (payload jsonb, event text, topic text, private boolean);
      create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into public.sent values (payload, event, topic, private) $$;`)
    const [a, b] = [await lab.member("Liv Live"), await lab.member("Mo Live")]
    await lab.sql("delete from public.sent")
    await lab.good(a, "connect_follow", { p_user: b.id, p_on: true })
    const sent = await lab.sql<{ payload: object; event: string; topic: string; private: boolean }>("select * from public.sent order by event, topic")
    expect(sent).toEqual(expect.arrayContaining([
      { payload: {}, event: "network", topic: `user:${a.id}`, private: true }, { payload: {}, event: "network", topic: `user:${b.id}`, private: true }, { payload: {}, event: "bell", topic: `user:${b.id}`, private: true },
    ]))
    expect(sent.every((m) => m.topic === `user:${a.id}` || m.topic === `user:${b.id}`)).toBe(true)
    await lab.sql("delete from public.sent")
    await lab.good(b, "connect_notification_read")
    expect(await lab.sql("select event, topic from public.sent")).toEqual([{ event: "bell", topic: `user:${b.id}` }])
    // A broken Realtime never undoes the follow.
    await lab.local.pg.exec("create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language plpgsql as $$ begin raise exception 'down'; end $$;")
    expect(await lab.good(b, "connect_follow", { p_user: a.id, p_on: true })).toMatchObject({ following: true })
    await lab.local.pg.exec("drop function realtime.send(jsonb, text, text, boolean)")
  })
})

describe("notifications", () => {
  it("belong to one person, can be read one by one or all at once, and can be muted by topic", async () => {
    const [a, b, c] = [await lab.member("Noa Notes"), await lab.member("Pia Follows"), await lab.member("Quin Follows", { audience: "private" })]
    await lab.good(b, "research_follow", { p_researcher: a.id, p_on: true })
    await lab.good(c, "research_follow", { p_researcher: a.id, p_on: true })
    const items = await lab.notes(a)
    // A follower who shows nobody their profile isn't named.
    expect(items.map((n) => [n.title, n.href])).toEqual([["A reader", "/network/followers"], ["Pia Follows", `/${b.slug}`]])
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
    await lab.good(a, "connect_mute", { p_muted: ["followers"] })
    await lab.good(await lab.member("Rex Later"), "connect_follow", { p_user: a.id, p_on: true })
    expect((await lab.good(a, "connect_bell")).unread).toBe(0)
    for (const topic of ["decisions", "connections"]) expect((await lab.call(a, "connect_mute", { p_muted: [topic] })).code).toBe("23514")
  })
  it("tell mutual followers about a new affiliation once a day, if they may see it; one-way followers aren't told", async () => {
    const [a, b, c] = [await lab.member("Rae Moves"), await lab.member("Sky Hears"), await lab.member("Tom Watches")]
    await lab.connect(a, b)
    await lab.good(c, "connect_follow", { p_user: a.id, p_on: true })
    const news = async (who = b) => (await lab.notes(who)).filter((n) => n.kind === "profile_update").length
    await lab.good(a, "connect_profile_save", { p: lab.profile("Rae Moves", { affiliation: "Hidden Place", privacy: { affiliations: "private" } }) })
    expect(await news()).toBe(0)
    for (const affiliation of ["New Place", "Newer Place"]) await lab.good(a, "connect_profile_save", { p: lab.profile("Rae Moves", { affiliation }) })
    expect(await news()).toBe(1)
    expect(await news(c)).toBe(0)
  })
})
