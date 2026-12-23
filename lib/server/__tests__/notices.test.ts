import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { DEFAULTS } from "@/lib/notices/types"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** The Notification Centre's tables and functions with the real migrations. All people are made up. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })
vi.mock("server-only", () => ({}))
let lab: Lab, a: User, b: User
let n = 0
beforeAll(async () => {
  lab = await connectLab()
  await lab.noLimits()
})
afterAll(() => lab?.close())
beforeEach(async () => {
  n += 1
  ;[a, b] = [await lab.local.createUser(`a${n}@kalyan.test`, { name: "Asha Test" }), await lab.local.createUser(`b${n}@kalyan.test`, { name: "Bela Test" })]
})
const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()
const notice = (key: string, over: object = {}) => ({ key, kind: "cal_today", title: `Notice ${key}`, href: "/panchang", data: { tz: "UTC", t: { k: `Notice ${key}` } }, priority: 1, grp: null, due: inMinutes(-1), expires: inMinutes(60), ...over })
const centre = (who: User) => lab.good(who, "notices_centre")
const store = async (who: User, list: object[], revision?: number) => lab.good("server", "notices_store", { p_user: who.id, p_revision: revision ?? (await centre(who)).revision, p_notices: list })
const titles = async (who: User) => (await lab.notes(who)).map((x) => x.title)
/** What pg_cron does every minute. */
const minute = () => lab.sql("select private.notices_deliver() n").then((r) => r[0].n)
const wall = (m: number) => { const t = new Date(Date.now() + m * 60_000).toISOString(); return { date: t.slice(0, 10), time: t.slice(11, 16) } }
const reminder = (over: object = {}) => ({ title: "Light the lamp", ...wall(120), timezone: "UTC", lead: 0, repeat: "none", kind: "reminder", until: null, ...over })
const ownChart = (who: User) => lab.sql(`insert into birth_charts (user_id, is_self, name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone) values ('${who.id}', true, 'Asha Test', 'female', '1988-06-23', '06:15', 'Pune', 18.52, 73.86, 'Asia/Kolkata')`)

describe("who may do what", () => {
  it("guests nothing, people nothing for others, and only the server stores notices", async () => {
    for (const [fn, args] of [["notices_tick", {}], ["notices_centre", {}], ["notices_settings_save", { p: {} }], ["reminder_save", { p: reminder() }], ["reminder_delete", { p_id: a.id }], ["notices_security", { p_what: "password" }], ["notices_store", { p_user: a.id, p_revision: 0, p_notices: [] }]] as const) await lab.refused("guest", fn, args)
    await lab.refused(a, "notices_store", { p_user: b.id, p_revision: 0, p_notices: [notice("x")] })
    for (const fn of ["notices_tick", "notices_centre"]) await lab.refused("server", fn)
    const id = await lab.good(a, "reminder_save", { p: reminder() })
    await lab.good(b, "reminder_delete", { p_id: id })
    expect([(await centre(a)).reminders.length, (await centre(b)).reminders.length]).toEqual([1, 0])
    await lab.good(a, "reminder_delete", { p_id: id })
    expect((await centre(a)).reminders).toEqual([])
  })
  it("the tables can't be read directly", async () => {
    for (const table of ["notice_preferences", "notice_queue", "reminders"])
      for (const role of ["anon", "authenticated", "service_role"]) expect((await lab.sql(`select bool_or(has_table_privilege('${role}', 'public.${table}', p)) ok from unnest(array['select','insert','update','delete']) p`))[0].ok, `${role} ${table}`).toBe(false)
    expect((await lab.sql(`select count(*)::int n from pg_class where relname in ('notice_preferences', 'notice_queue', 'reminders') and relrowsecurity`))[0].n).toBe(3)
    expect((await lab.sql(`select bool_or(has_function_privilege(r, 'private.notices_deliver(uuid)', 'execute')) ok from unnest(array['anon','authenticated','service_role']) r`))[0].ok).toBe(false)
  })
  it("a suspended account gets nothing", async () => {
    await store(a, [notice("later", { due: inMinutes(5) })])
    await lab.sql(`update profiles set status = 'suspended' where id = '${a.id}'`)
    await lab.sql(`update notice_queue set due_at = now() - interval '1 minute' where user_id = '${a.id}'`)
    await minute()
    expect((await lab.sql(`select count(*)::int n from research_notifications where user_id = '${a.id}'`))[0].n).toBe(0)
    await lab.refused(a, "notices_tick")
  })
})

describe("delivery", () => {
  it("each notice once, at its time, never after it is of use", async () => {
    const list = [notice("now"), notice("soon", { due: inMinutes(30) }), notice("over", { due: inMinutes(-90), expires: inMinutes(-30) })]
    await store(a, list)
    expect(await titles(a)).toEqual(["Notice now"])
    // Planned again, asked again, run again: still one.
    await store(a, list)
    await lab.good(a, "notices_tick")
    await minute()
    expect(await titles(a)).toEqual(["Notice now"])
    await lab.sql(`update notice_queue set due_at = now() where user_id = '${a.id}' and key = 'soon'`)
    await Promise.all([minute(), minute(), lab.good(a, "notices_tick")])
    expect(await titles(a)).toEqual(["Notice soon", "Notice now"])
    expect((await lab.good(a, "connect_bell")).unread).toBe(2)
    expect(await titles(b)).toEqual([])
  })
  it("a new summary replaces the old one only while that is unread", async () => {
    await store(a, [notice("day:1", { grp: "summary" })])
    await store(a, [notice("day:2", { grp: "summary" })])
    expect(await titles(a)).toEqual(["Notice day:2"])
    await lab.good(a, "connect_notification_read", {})
    await store(a, [notice("day:3", { grp: "summary" })])
    expect(await titles(a)).toEqual(["Notice day:3", "Notice day:2"])
  })
  it("planning is asked for once a day, not by every tab", async () => {
    expect([(await lab.good(a, "notices_tick")).plan, (await lab.good(a, "notices_tick")).plan]).toEqual([true, false])
    await store(a, [])
    await lab.sql(`update notice_preferences set planned_at = now() - interval '21 hours' where user_id = '${a.id}'`)
    expect((await lab.good(a, "notices_tick")).plan).toBe(true)
  })
  it("other choices or birth details throw away what was planned, and late answers from before are refused", async () => {
    const { revision } = await centre(a)
    await store(a, [notice("later", { due: inMinutes(30) })])
    await lab.good(a, "notices_settings_save", { p: { ...DEFAULTS, summary: false } })
    const waiting = async () => (await lab.sql(`select count(*)::int n from notice_queue where user_id = '${a.id}' and delivered_at is null`))[0].n
    expect(await waiting()).toBe(0)
    expect(await store(a, [notice("old")], revision)).toBe(0)
    expect(await titles(a)).toEqual([])
    for (const change of [() => ownChart(a), () => lab.sql(`update birth_charts set birth_time = '07:15' where user_id = '${a.id}'`), () => lab.sql(`delete from birth_charts where user_id = '${a.id}'`)]) {
      await store(a, [notice("later", { due: inMinutes(30) })])
      expect(await waiting()).toBe(1)
      await change()
      expect(await waiting()).toBe(0)
    }
    // Opening or tagging one's Kundli is no change of birth details.
    await ownChart(a)
    await store(a, [notice("later", { due: inMinutes(30) })])
    await lab.sql(`update birth_charts set summary = '{"x":1}' where user_id = '${a.id}'`)
    expect(await waiting()).toBe(1)
  })
  it("withdrawing the consent for birth data removes what was worked out from it", async () => {
    await lab.sql(`insert into profile_details (user_id, birth_consent_version) values ('${a.id}', '2026-12-01') on conflict (user_id) do update set birth_consent_version = excluded.birth_consent_version`)
    await store(a, [notice("dasha", { kind: "own_dasha" }), notice("later", { due: inMinutes(30) })])
    await lab.good(a, "notices_security", { p_what: "password" })
    expect((await centre(a)).consent).toBe(true)
    await lab.sql(`update profile_details set birth_consent_version = null where user_id = '${a.id}'`)
    expect(await titles(a)).toEqual(["Your password was changed"])
    expect((await centre(a)).consent).toBe(false)
  })
})

describe("reminders", () => {
  it("arrive on time and once; repeating ones move on without making up for missed days", async () => {
    await lab.good(a, "reminder_save", { p: reminder() })
    await lab.good(a, "reminder_save", { p: reminder({ title: "Every day", repeat: "daily", lead: 10 }) })
    await minute()
    expect(await titles(a)).toEqual([])
    await lab.sql(`update reminders set starts = starts - interval '3 days', next_at = next_at - interval '3 days' where user_id = '${a.id}'`)
    await minute()
    await minute()
    expect((await titles(a)).sort()).toEqual(["Every day", "Light the lamp"])
    const left = (await centre(a)).reminders
    expect(left.map((r: any) => r.title)).toEqual(["Every day"])
    expect(Date.parse(left[0].at)).toBeGreaterThan(Date.now())
    expect(Date.parse(left[0].at)).toBeLessThan(Date.now() + 86_400_000 + 60_000)
  })
  it("keep to the clock of their place", async () => {
    const next = async (starts: string, zone: string, repeat: string, after: string, lead = 0) => {
      const [r] = await lab.sql(`select private.notice_iso(at) at, private.notice_iso(due) due from private.reminder_next('${starts}', '${zone}', '${repeat}', ${lead}, '${after}')`)
      return lead ? [r.at, r.due] : r.at
    }
    // New York: the clocks go forward on 14 March 2027.
    expect([await next("2027-03-01 07:00", "America/New_York", "daily", "2027-03-13T12:30:00Z"), await next("2027-03-01 07:00", "America/New_York", "daily", "2027-03-12T12:30:00Z")]).toEqual(["2027-03-14T11:00:00Z", "2027-03-13T12:00:00Z"])
    expect([await next("2027-01-31 09:00", "UTC", "monthly", "2027-02-01T00:00:00Z"), await next("2027-01-31 09:00", "UTC", "monthly", "2027-03-01T00:00:00Z")]).toEqual(["2027-02-28T09:00:00Z", "2027-03-31T09:00:00Z"])
    expect(await next("2024-02-29 09:00", "UTC", "yearly", "2027-01-01T00:00:00Z")).toBe("2027-02-28T09:00:00Z")
    expect(await next("2027-01-04 09:00", "Asia/Kolkata", "weekly", "2027-01-12T00:00:00Z")).toBe("2027-01-18T03:30:00Z")
    expect(await next("2027-01-04 09:00", "UTC", "daily", "2027-01-05T08:30:00Z", 60)).toEqual(["2027-01-06T09:00:00Z", "2027-01-06T08:00:00Z"])
    expect(await next("2027-01-04 09:00", "UTC", "none", "2027-01-05T00:00:00Z")).toBeNull()
  })
  it("a Muhurta that is over is not announced", async () => {
    await lab.good(a, "reminder_save", { p: reminder({ kind: "muhurta", title: "Good hours", until: inMinutes(180) }) })
    await lab.sql(`update reminders set starts = starts - interval '4 hours', next_at = next_at - interval '4 hours', until_at = now() - interval '1 hour' where user_id = '${a.id}'`)
    await minute()
    expect([await titles(a), (await centre(a)).reminders]).toEqual([[], []])
  })
  it("refuses the past, unknown zones and too many", async () => {
    const no = (over: object) => lab.refused(a, "reminder_save", { p: reminder(over) }, "P0001")
    expect(await no(wall(-10))).toBe("Please choose a time in the future.")
    expect(await no({ timezone: "Nowhere/Land" })).toBe("Unknown time zone")
    await lab.refused(a, "reminder_save", { p: reminder({ title: "x".repeat(121) }) }, "23514")
    // Half an hour left, asked for an hour before: right away.
    await lab.good(a, "reminder_save", { p: reminder({ ...wall(30), lead: 60 }) })
    await lab.good(a, "notices_tick")
    expect(await titles(a)).toEqual(["Light the lamp"])
    for (let i = 0; i < 50; i++) await lab.good(a, "reminder_save", { p: reminder() })
    expect(await no({})).toContain("up to 50")
  })
})

describe("account and history", () => {
  it("tells of a new browser, not of the first or a known one", async () => {
    for (const d of ["Chrome|Windows", "Chrome|Windows", "Safari|iPhone", "Safari|iPhone", "Chrome|Windows"]) await lab.good(a, "notices_tick", { p_device: d })
    expect(await titles(a)).toEqual(["New sign-in: Safari, iPhone"])
  })
  it("can be read by area, and the old way of asking still works", async () => {
    await store(a, [notice("c"), notice("o", { kind: "own_dasha" })])
    await lab.good(a, "notices_security", { p_what: "email" })
    await lab.sql(`insert into research_notifications (user_id, kind, title, href) values ('${a.id}', 'new_paper', 'A paper', '/research')`)
    const area = async (p_area: string) => (await lab.good(a, "connect_notifications", { p_area })).items.map((x: any) => x.title)
    expect([await area("calendar"), await area("personal"), await area("account"), await area("work"), await area("reminders")]).toEqual([["Notice c"], ["Notice o"], ["Your email address was changed"], ["A paper"], []])
    expect((await lab.good(a, "connect_notifications", { p_before: null, p_unread: true })).items).toHaveLength(4)
  })
  it("is part of the copy of one's data and goes with the account", async () => {
    await lab.good(a, "reminder_save", { p: reminder() })
    await lab.good(a, "notices_tick", { p_device: "Chrome|Windows" })
    expect(await lab.good(a, "account_export")).toMatchObject({ reminders: [{ title: "Light the lamp" }], noticeSettings: { browsers: ["Chrome|Windows"] } })
    await lab.sql(`delete from auth.users where id = '${a.id}'`)
    expect((await lab.sql(`select (select count(*) from reminders where user_id = '${a.id}')::int + (select count(*) from notice_preferences where user_id = '${a.id}')::int n`))[0].n).toBe(0)
  })
  it("choices that are damaged fall back one by one", async () => {
    const { readSettings } = await import("../notices")
    expect(readSettings(null)).toEqual(DEFAULTS)
    expect(readSettings({ summaryTime: "99:00", quiet: false, off: ["dasha"], extra: 1 })).toEqual({ ...DEFAULTS, quiet: false, off: ["dasha"] })
  })
})
