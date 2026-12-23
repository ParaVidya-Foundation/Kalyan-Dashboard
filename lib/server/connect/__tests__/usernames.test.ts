import { readdirSync } from "node:fs"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { isProfilePath, PAGES, USERNAME } from "@/lib/usernames"
import { connectLab, type Lab } from "@/test/support/connect"

/** Usernames, asked the way a hand-made request would. All people are made up. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
let lab: Lab
beforeAll(async () => {
  lab = await connectLab()
  await lab.noLimits()
})
afterAll(() => lab?.close())

/** Everything at the first level of the site: pages, also inside (groups), and public folders. */
const folders = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => (d.name.startsWith("(") ? folders(`${dir}/${d.name}`) : d.name.startsWith("[") ? [] : [d.name]))
const username = async (id: string) => (await lab.sql(`select username from public.profiles where id = '${id}'`))[0].username as string
const named = (email: string, full_name?: string) => lab.local.createUser(email, { name: full_name ?? "" })

describe("usernames", () => {
  it("can't be the name of a page or a folder of files", async () => {
    const routes = folders("app"), names = [...routes, ...folders("public")].map((n) => n.toLowerCase())
    const free = (await lab.sql(`select n from unnest(array[${names.map((n) => `'${n}'`)}]) n where not private.username_reserved(n)`)).map((r) => r.n)
    expect(free).toEqual([])
    // The browser's own list decides where the account menu stands.
    expect(routes.filter((r) => USERNAME.test(r) && !PAGES.has(r))).toEqual([])
    expect([isProfilePath("/store"), isProfilePath("/Cart"), isProfilePath("/asha/network"), isProfilePath("/asha-rao")]).toEqual([false, false, false, true])
  })
  it("every account gets a free one from its name, never from the e-mail address", async () => {
    const [a, b, c, d, e] = [await named("secret.address@kalyan.test", "Renée O'Dell"), await named("u2@kalyan.test", "Renée O'Dell"), await named("u3@kalyan.test", "आशा"), await named("u4@kalyan.test", "Store"), await named("u5@kalyan.test")]
    expect(await username(a.id)).toBe("renee-odell")
    expect(await username(b.id)).toBe("r-odell")
    for (const u of [c, d, e]) expect(await username(u.id)).toMatch(/^member-[a-z]{6}$/)
  })
  it("comes with a public profile once the address is confirmed and there is a name", async () => {
    const seen = async (slug: string) => lab.person("guest", slug)
    const [a, nameless, mail] = [await named("p1@kalyan.test", "Priya Public"), await named("p2@kalyan.test"), await named("p3@kalyan.test", "p3@kalyan.test")]
    expect(await seen("priya-public")).toMatchObject({ name: "Priya Public", kind: "member", birth: null, photo: null })
    expect(JSON.stringify(await seen("priya-public"))).not.toContain("p1@")
    for (const u of [nameless, mail]) expect(await seen(await username(u.id))).toBeNull()
    // A name given later, or changed, reaches the profile; an address never does.
    await lab.sql(`update profiles set display_name = 'Nila Named' where id = '${nameless.id}'`)
    expect((await seen(await username(nameless.id))).name).toBe("Nila Named")
    await lab.sql(`update profiles set display_name = 'Priya Renamed' where id = '${a.id}'`)
    expect((await seen("priya-public")).name).toBe("Priya Renamed")
    await lab.sql(`update profiles set display_name = 'p1@kalyan.test' where id = '${a.id}'`)
    expect((await seen("priya-public")).name).toBe("Priya Renamed")
    // Unconfirmed: nothing until the link in the e-mail is opened.
    await lab.sql(`insert into auth.users (email, password, raw_user_meta_data, email_confirmed_at) values ('p4@kalyan.test', 'x', '{"full_name":"Una Unconfirmed"}', null)`)
    expect(await seen("una-unconfirmed")).toBeNull()
    await lab.sql(`update auth.users set email_confirmed_at = now() where email = 'p4@kalyan.test'`)
    expect((await seen("una-unconfirmed")).name).toBe("Una Unconfirmed")
    // Its owner can hide it, and it stays hidden through a change of name.
    await lab.good(a, "connect_audience_set", { p_audience: "private" })
    await lab.sql(`update profiles set display_name = 'Priya Again' where id = '${a.id}'`)
    expect(await seen("priya-public")).toBeNull()
    // Completing it doesn't open it again, and works once.
    await lab.good(a, "connect_join", { p_name: "Priya Again", p_kind: "teacher" })
    await lab.good(a, "connect_join", { p_name: "Someone Else", p_kind: "student" })
    expect((await lab.good(a, "connect_me")).profile).toMatchObject({ name: "Priya Again", kind: "teacher", audience: "private" })
  })
  it("is the address of the professional profile, however that is made", async () => {
    const [a, b] = [await named("j1@kalyan.test", "Jo Joiner"), await named("j2@kalyan.test", "Ro Writer")]
    expect(await lab.good(a, "connect_join", { p_name: "Another Name", p_kind: "student" })).toBe("jo-joiner")
    await lab.good(b, "research_join", { p_name: "Another Name" })
    expect((await lab.good(b, "connect_me")).profile.slug).toBe("ro-writer")
  })
  it("can be changed without a visible profile; the old one leads its owner on and stays theirs", async () => {
    const [a, b] = [await named("c1@kalyan.test", "Cal Change"), await named("c2@kalyan.test", "Dee Other")]
    await lab.good(a, "connect_audience_set", { p_audience: "private" })
    expect(await lab.good(a, "connect_username_set", { p_slug: "cal-new" })).toBe("cal-new")
    expect(await username(a.id)).toBe("cal-new")
    expect(await lab.person(a, "cal-change")).toEqual({ moved: "cal-new" })
    // Nobody else learns that the account exists.
    for (const who of ["guest", b] as const) for (const name of ["cal-change", "cal-new"]) expect(await lab.person(who, name)).toBeNull()
    for (const p_slug of ["cal-change", "cal-new", "education", "store", "settings", "kundlicloud"]) expect((await lab.call(b, "connect_username_set", { p_slug })).message, p_slug).toMatch(/taken|reserved/)
    await lab.refused("guest", "connect_username_set", { p_slug: "guest-name" })
  })
  it("can't be written directly, nor read for other people", async () => {
    const [a, b] = [await named("w1@kalyan.test", "Wes Write"), await named("w2@kalyan.test", "Xia Read")]
    const rest = (user: typeof a, path: string, init: RequestInit = {}) => fetch(`${lab.local.url}/rest/v1/${path}`, { ...init, headers: { apikey: lab.local.env.SUPABASE_PUBLISHABLE_KEY!, authorization: `Bearer ${lab.local.token(user, "aal1")}`, "content-type": "application/json" } })
    expect((await rest(a, `profiles?id=eq.${a.id}`, { method: "PATCH", body: JSON.stringify({ username: "store" }) })).ok).toBe(false)
    expect(await username(a.id)).toBe("wes-write")
    expect(await (await rest(a, `profiles?select=username&id=eq.${b.id}`)).json()).toEqual([])
  })
})

describe("usernames from real names", () => {
  const check = async (username: string, first = "", middle = "", last = "", user: string | null = null) => (await lab.good("server", "username_check", { p_username: username, p_first: first, p_middle: middle, p_last: last, p_user: user })) as { state: string | null; ideas: string[] }
  const meta = (email: string, data: object, confirmed = true) => lab.sql(`insert into auth.users (email, password, raw_user_meta_data, email_confirmed_at) values ('${email}', 'x', '${JSON.stringify(data).replace(/'/g, "''")}', ${confirmed ? "now()" : "null"}) returning id`).then((r) => r[0].id as string)

  it("are suggested as firstname-lastname, then with the middle name or an initial, never with numbers", async () => {
    expect((await check("", "Zoë", "Marie", "O’Hara")).ideas).toEqual(["zoe-ohara", "zoe-m-ohara", "zoe-marie-ohara", "zoe-marie"])
    await named("r1@kalyan.test", "Zoe O'Hara")
    const { ideas } = await check("", "Zoe", "Marie", "O'Hara")
    expect(ideas).toEqual(["zoe-m-ohara", "zoe-marie-ohara", "zoe-marie", "z-marie-ohara"])
    expect(ideas.join()).not.toMatch(/\d/)
    // Another script: nothing is guessed, they write it themselves.
    expect((await check("", "आशा", "", "राव")).ideas).toEqual([])
  })
  it("are unique whatever the case, and can't be a look-alike of another one", async () => {
    await named("r2@kalyan.test", "Ravi Lotus")
    for (const name of ["ravi-lotus", "RAVI-Lotus", "ravilotus", "ra-vilotus"]) expect((await check(name)).state, name).toBe("taken")
    expect((await check("ravi-lotusa")).state).toBe("free")
    await expect(lab.sql(`update profiles set username = 'ravi-lotus' where display_name = 'Zoe O''Hara'`)).rejects.toThrow(/unique|duplicate/)
  })
  it("can't be those of the site or its staff, nor have digits when they are new", async () => {
    for (const name of ["admin", "ravi-admin", "kalyan-support", "kalyanteam", "official-ravi", "paravidya-foundation", "reset-password", "your-test", "member-abcdef"]) expect((await check(name)).state, name).toBe("reserved")
    for (const name of ["ravi1", "ab", "-ravi", "ravi--lotus", "ravi_lotus", "रवि", "a".repeat(31)]) expect((await check(name)).state, name).toBe("invalid")
    // Kalyan is a first name too.
    expect((await check("kalyan-singh")).state).toBe("free")
  })
  it("chosen at sign-up is given once the address is confirmed, and gives nothing away before", async () => {
    const id = await meta("s1@kalyan.test", { full_name: "Tara Quill Reed", first_name: "Tara", middle_name: "Quill", last_name: "Reed", username: "tara-q-reed" }, false)
    expect(await username(id)).toMatch(/^member-[a-z]{6}$/)
    expect((await check("tara-q-reed")).state).toBe("free")
    await lab.sql(`update auth.users set email_confirmed_at = now() where id = '${id}'`)
    expect(await username(id)).toBe("tara-q-reed")
    expect((await lab.person("guest", "tara-q-reed")).name).toBe("Tara Quill Reed")
    // Two people wanted the same one: the second gets the next suggestion for their name.
    const other = await meta("s2@kalyan.test", { full_name: "Tara Quill Reed", first_name: "Tara", middle_name: "Quill", last_name: "Reed", username: "tara-q-reed" }, false)
    await lab.sql(`update auth.users set email_confirmed_at = now() where id = '${other}'`)
    expect(await username(other)).toBe("tara-reed")
  })
  it("asked for around the form are checked all the same", async () => {
    expect(await username(await meta("s3@kalyan.test", { full_name: "Una Forge", username: "admin" }))).toBe("una-forge")
    const posing = await meta("s4@kalyan.test", { full_name: "Kalyan Support", first_name: "Kalyan", last_name: "Support", username: "kalyan-support" })
    expect(await username(posing)).toMatch(/^member-/)
    expect((await lab.sql(`select display_name from profiles where id = '${posing}'`))[0].display_name).toBeNull()
  })
  it("placeholders give way without using up a change, and the three changes a month still hold", async () => {
    const strict = await connectLab()
    try {
      const a = await strict.local.createUser("t1@kalyan.test", { name: "आशा राव" })
      expect((await strict.sql(`select username from profiles where id = '${a.id}'`))[0].username).toMatch(/^member-/)
      for (const p_slug of ["asha-rao", "asha-r", "a-rao", "asha-devi"]) expect(await strict.good(a, "connect_username_set", { p_slug })).toBe(p_slug)
      expect((await strict.call(a, "connect_username_set", { p_slug: "asha-nila" })).message).toBeTruthy()
      // Every old address leads on, and nobody else can have it.
      expect(await strict.person("guest", "asha-rao")).toEqual({ moved: "asha-devi" })
      const b = await strict.local.createUser("t2@kalyan.test", { name: "Asha Rao" })
      expect((await strict.sql(`select username from profiles where id = '${b.id}'`))[0].username).not.toBe("asha-rao")
      expect((await strict.sql(`select id from profiles where username = 'asha-devi'`))[0].id).toBe(a.id)
    } finally {
      await strict.close()
    }
  })
  it("of older accounts stay, also with digits, and they can go back to them", async () => {
    const a = await named("o1@kalyan.test", "Otto Older")
    await lab.sql(`update profiles set username = 'otto-77' where id = '${a.id}'`)
    expect(await lab.good(a, "connect_username_set", { p_slug: "otto-older" })).toBe("otto-older")
    expect(await lab.good(a, "connect_username_set", { p_slug: "otto-77" })).toBe("otto-77")
  })
  it("and names that pose as staff are refused, except for staff", async () => {
    const a = await named("n1@kalyan.test", "Nora Plain")
    const rename = (user: typeof a, display_name: string) => fetch(`${lab.local.url}/rest/v1/profiles?id=eq.${user.id}`, { method: "PATCH", headers: { apikey: lab.local.env.SUPABASE_PUBLISHABLE_KEY!, authorization: `Bearer ${lab.local.token(user, "aal1")}`, "content-type": "application/json", prefer: "return=representation" }, body: JSON.stringify({ display_name }) })
    for (const name of ["Kalyan Support", "Nora (Admin)", "Official Nora", "ＡＤＭＩＮ Nora", "N\u043era Plain"]) expect((await rename(a, name)).ok, name).toBe(false)
    expect((await rename(a, "Nora Kalyan")).ok).toBe(true)
    expect((await lab.call(a, "connect_profile_save", { p: lab.profile("Kalyan Team") })).message).toMatch(/real name/)
    const staff = await lab.local.createUser("n2@kalyan.test", { name: "Ada Adler", role: "admin" })
    expect((await rename(staff, "Ada, Kalyan Support")).ok).toBe(true)
  })
  it("can be asked about only through the server", async () => {
    const a = await named("q1@kalyan.test", "Quinn Ask")
    for (const who of ["guest", a] as const) expect((await lab.call(who, "username_check", { p_username: "x", p_first: "", p_middle: "", p_last: "" })).code).toBe("42501")
  })
})
