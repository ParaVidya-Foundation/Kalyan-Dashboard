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
    expect(await username(a.id)).toBe("renee-o-dell")
    expect(await username(b.id)).toMatch(/^renee-o-dell-[0-9a-f]{6}$/)
    for (const u of [c, d, e]) expect(await username(u.id)).toMatch(/^member-[0-9a-f]{6}$/)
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
    for (const p_slug of ["cal-change", "cal-new", "education", "store", "settings", "kundlicloud"]) expect((await lab.call(b, "connect_username_set", { p_slug })).message, p_slug).toMatch(/taken/)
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
