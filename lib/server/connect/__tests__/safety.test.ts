import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { connectLab, type Lab, type User } from "@/test/support/connect"

/** Endorsements, credentials, reports, restrictions, appeals, projects, credits and limits. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

type Member = User & { slug: string }
let lab: Lab
let lead: Member, friend: Member, stranger: Member
let moderator: Member, editor: Member, admin: Member, admin2: Member, boss: Member
const none = "00000000-0000-4000-8000-000000000000"

beforeAll(async () => {
  lab = await connectLab()
  ;[lead, friend, stranger] = [await lab.member("Lea Lead"), await lab.member("Finn Friend"), await lab.member("Sam Stranger")]
  ;[moderator, editor, admin, admin2, boss] = [await lab.member("Mo Moderator", {}, "moderator"), await lab.member("Ed Editor", {}, "editor"), await lab.member("Al Admin", {}, "admin"), await lab.member("Ann Admin", {}, "admin"), await lab.member("Bea Boss", {}, "super_admin")]
})
afterAll(() => lab?.close())

describe("limits", () => {
  it("follows, endorsements, credentials and applications stop at their limit", async () => {
    const eager = await lab.member("Eager Person")
    await lab.sql(`insert into research_limits select a || ':${eager.id}', to_timestamp(floor(extract(epoch from now()) / 86400) * 86400), 1000 from unnest(array['endorse', 'credential', 'apply', 'invite', 'project']) a`)
    await lab.sql(`insert into research_limits select 'follow:${eager.id}', to_timestamp(floor(extract(epoch from now()) / 3600) * 3600), 1000`)
    await lab.refused(eager, "connect_follow", { p_user: lead.id, p_on: true }, "54000")
    await lab.refused(eager, "connect_endorse", { p_user: lead.id, p_skill: "Chart Reading", p_on: true }, "54000")
    await lab.refused(eager, "connect_credential_add", { p: { kind: "qualification", title: "Degree", evidence: "Here" } }, "54000")
    await lab.refused(eager, "connect_project_apply", { p_id: none, p_role: null, p_note: null }, "54000")
    await lab.refused(eager, "connect_project_save", { p_id: null, p: {}, p_submit: false }, "54000")
    await lab.noLimits()
  })
})

describe("endorsements", () => {
  const endorse = (who: User, p_on = true, p_skill = "Chart Reading") => lab.call(who, "connect_endorse", { p_user: lead.id, p_skill, p_on })
  const skill = async () => (await lab.person("guest", lead.slug)).skills[0]

  it("come only from confirmed people who have followed each other for a week", async () => {
    expect((await endorse(stranger)).message).toMatch(/follow you back/)
    await lab.good(stranger, "connect_follow", { p_user: lead.id, p_on: true })
    expect((await endorse(stranger)).message).toMatch(/follow you back/)
    expect((await endorse(lead)).code).toBe("P0001")
    await lab.connect(lead, friend)
    expect((await endorse(friend)).message).toMatch(/week/)
    await lab.sql("update research_follows set created_at = now() - interval '8 days'")
    expect((await endorse(friend, true, "Invented Skill")).code).toBe("P0001")
    await lab.sql(`update auth.users set email_confirmed_at = null where id = '${friend.id}'`)
    expect((await endorse(friend)).message).toMatch(/e-mail/)
    await lab.sql(`update auth.users set email_confirmed_at = now() where id = '${friend.id}'`)
    expect((await endorse(friend)).code).toBeUndefined()
    await endorse(friend)
    expect((await skill()).count).toBe(1)
  })
  it("stop counting when the endorser is suspended, and can be removed for good by the owner", async () => {
    await lab.sql(`update profiles set status = 'suspended' where id = '${friend.id}'`)
    expect((await skill()).count).toBe(0)
    await lab.sql(`update profiles set status = 'active' where id = '${friend.id}'`)
    await lab.good(stranger, "connect_endorsement_hide", { p_endorser: friend.id, p_skill: "Chart Reading" })
    expect((await skill()).count).toBe(1)
    await lab.good(lead, "connect_endorsement_hide", { p_endorser: friend.id, p_skill: "Chart Reading" })
    await endorse(friend, false)
    await endorse(friend)
    expect((await skill()).count).toBe(0)
  })
  it("end when either stops following, and with the skill", async () => {
    const [a, b] = [await lab.member("Ida Skilled"), await lab.member("Jon Endorses")]
    const count = async () => (await lab.sql(`select count(*)::int as n from connect_endorsements where user_id = '${a.id}'`))[0].n
    const go = async () => {
      await lab.connect(a, b)
      await lab.sql("update research_follows set created_at = now() - interval '8 days'")
      await lab.good(b, "connect_endorse", { p_user: a.id, p_skill: "Chart Reading", p_on: true })
    }
    await go()
    await lab.good(a, "connect_follow", { p_user: b.id, p_on: false })
    expect(await count()).toBe(0)
    await go()
    await lab.good(a, "connect_profile_save", { p: lab.profile("Ida Skilled", { skills: ["Something Else"] }) })
    expect(await count()).toBe(0)
  })
})

describe("credentials", () => {
  const add = (who: User, over: object = {}) => lab.good(who, "connect_credential_add", { p: { kind: "qualification", title: "Diploma of Lanterns", issuer: "Lantern College", year: 2010, evidence: "Ask the registry, number 42", ...over } })
  const latest = async (who: User) => (await lab.good(who, "connect_me")).credentials[0]

  it("count only after an admin checked them; the evidence is never public and is then erased", async () => {
    await add(stranger)
    const { id } = await latest(stranger)
    expect((await lab.person("guest", stranger.slug)).credentials).toEqual([])
    for (const who of [stranger, friend, moderator, editor]) {
      await lab.refused(who, "connect_credential_list", { p_status: "all" })
      await lab.refused(who, "connect_credential_decide", { p_id: id, p_status: "verified", p_note: null })
    }
    expect(await lab.refused(admin, "connect_credential_decide", { p_id: id, p_status: "verified", p_note: null }, "42501", "aal1")).toBe("MFA_REQUIRED")
    expect((await lab.call(admin, "connect_credential_list", { p_status: "pending" })).raw).toContain("number 42")
    for (const who of ["guest", friend, stranger] as const) expect((await lab.call(who, "connect_person", { p_slug: stranger.slug })).raw).not.toContain("number 42")
    expect((await lab.call(admin, "connect_credential_decide", { p_id: id, p_status: "declined", p_note: null })).code).toBe("P0001")
    await lab.good(admin, "connect_credential_decide", { p_id: id, p_status: "verified", p_note: null })
    const seen = await lab.person("guest", stranger.slug)
    expect([seen.credentials[0].title, seen.marks.qualification]).toEqual(["Diploma of Lanterns", true])
    expect((await lab.sql(`select evidence, decided_by = '${admin.id}' as by from connect_credentials where id = '${id}'`))[0]).toEqual({ evidence: null, by: true })
    expect((await lab.notes(stranger))[0].kind).toBe("credential_verified")
    await lab.good(admin, "connect_credential_decide", { p_id: id, p_status: "revoked", p_note: "The registry withdrew it." })
    expect((await lab.person("guest", stranger.slug)).marks.qualification).toBe(false)
  })
  it("nobody decides about their own, or removes someone else's", async () => {
    await add(admin)
    const { id } = await latest(admin)
    await lab.refused(admin, "connect_credential_decide", { p_id: id, p_status: "verified", p_note: null })
    await lab.good(friend, "connect_credential_remove", { p_id: id })
    expect((await latest(admin)).id).toBe(id)
    await lab.good(admin, "connect_credential_remove", { p_id: id })
    expect(await latest(admin)).toBeUndefined()
  })
  it("a checked affiliation loses its mark when it is changed", async () => {
    await add(friend, { kind: "affiliation", title: "Something Grander" })
    const c = await latest(friend)
    expect(c.title).toBe("Lantern College")
    await lab.good(admin, "connect_credential_decide", { p_id: c.id, p_status: "verified", p_note: null })
    expect((await lab.person("guest", friend.slug)).marks.affiliation).toBe(true)
    await lab.good(friend, "connect_profile_save", { p: lab.profile("Finn Friend", { affiliation: "Grand Palace" }) })
    expect((await lab.person("guest", friend.slug)).marks.affiliation).toBe(false)
  })
  it("nobody can give themselves a mark", async () => {
    await lab.refused(stranger, "research_person_set", { p_user: stranger.id, p_what: "identity", p_on: true })
    await lab.refused(admin, "research_person_set", { p_user: admin.id, p_what: "identity", p_on: true })
    expect((await lab.person("guest", lead.slug)).marks).toEqual({ email: true, identity: false, affiliation: false, qualification: false })
  })
})

describe("reports, restrictions and appeals", () => {
  let target: Member
  const report = (who: User, over: object = {}) => lab.call(who, "research_report", { p: { targetType: "researcher", targetId: target.id, reason: "harassment", details: "A made-up report that is long enough.", ...over } })
  beforeAll(async () => void (target = await lab.member("Ray Reported", { audience: "members" })))

  it("a members-only profile can be reported by members; a hidden one can't be probed", async () => {
    expect((await report(stranger)).code).toBeUndefined()
    const hidden = await lab.member("Hid Den", { audience: "private" })
    expect((await report(stranger, { targetId: hidden.id })).code).toBe("P0001")
    expect((await lab.call("server", "research_report_guest", { p: { targetType: "researcher", targetId: target.id, reason: "privacy", details: "A made-up report that is long enough.", contactEmail: "a@example.test" }, p_key: "k" })).code).toBe("P0001")
  })
  it("moderators open a case only when there is a report; each look is logged", async () => {
    for (const who of [stranger, friend, target]) await lab.refused(who, "connect_case", { p_user: target.id })
    expect(await lab.refused(moderator, "connect_case", { p_user: target.id }, "42501", "aal1")).toBe("MFA_REQUIRED")
    for (const who of [moderator, editor]) await lab.refused(who, "connect_case", { p_user: stranger.id })
    const seen = await lab.good(moderator, "connect_case", { p_user: target.id })
    expect([seen.reports.length, seen.canRestrict, seen.canSuspend]).toEqual([1, false, false])
    expect(Object.keys(seen)).not.toContain("birth")
    expect((await lab.good(admin, "connect_case", { p_user: stranger.id })).canRestrict).toBe(true)
    expect((await lab.sql(`select count(*)::int as n from audit_logs where action = 'connect.case_opened' and target_id = '${target.id}'`))[0].n).toBe(1)
  })
  it("only admins restrict, with a reason; it hides the profile and stops everything that reaches others", async () => {
    const args = { p_user: target.id, p_kind: "restriction", p_on: true, p_reason: "Repeated unwanted requests." }
    for (const who of [stranger, target, moderator, editor]) await lab.refused(who, "connect_restrict", args)
    await lab.refused(admin, "connect_restrict", { ...args, p_user: admin.id })
    await lab.refused(admin, "connect_restrict", { ...args, p_user: boss.id })
    expect((await lab.call(admin, "connect_restrict", { ...args, p_reason: "no" })).code).toBe("P0001")
    await lab.good(admin, "connect_restrict", args)
    for (const who of [stranger, friend, admin]) expect(await lab.person(who, target.slug)).toBeNull()
    expect((await lab.good(target, "connect_standing"))).toMatchObject({ restricted: true, suspended: false, reason: "Repeated unwanted requests." })
    await lab.refused(target, "connect_follow", { p_user: stranger.id, p_on: true }, "P0001")
    await lab.refused(target, "connect_project_save", { p_id: null, p: {}, p_submit: false })
    await lab.refused(target, "connect_credential_add", { p: { kind: "qualification", title: "Degree", evidence: "Here" } })
    expect((await lab.call(target, "research_follow", { p_researcher: stranger.id, p_on: true })).code).toBe("P0001")
    expect((await lab.notes(target))[0].kind).toBe("restricted")
  })
  it("appeals: one at a time, decided by somebody else, with an explanation", async () => {
    expect((await lab.call(stranger, "connect_appeal", { p_message: "There is nothing to appeal here." })).code).toBe("P0001")
    await lab.refused("guest", "connect_appeal", { p_message: "There is nothing to appeal here." })
    await lab.good(target, "connect_appeal", { p_message: "Please look at this again, it was a mistake." })
    expect((await lab.call(target, "connect_appeal", { p_message: "Please look at this again, it was a mistake." })).code).toBe("P0001")
    for (const who of [stranger, target, moderator, editor]) await lab.refused(who, "connect_appeal_list", { p_status: "open" })
    const [appeal] = await lab.good(admin, "connect_appeal_list", { p_status: "open" })
    expect(appeal).toMatchObject({ by: "Al Admin", reason: "Repeated unwanted requests." })
    for (const who of [target, moderator, editor]) await lab.refused(who, "connect_appeal_decide", { p_id: appeal.id, p_grant: true, p_note: "Fine" })
    expect(await lab.refused(admin, "connect_appeal_decide", { p_id: appeal.id, p_grant: false, p_note: "No" })).toMatch(/Someone other/)
    expect((await lab.call(admin2, "connect_appeal_decide", { p_id: appeal.id, p_grant: true, p_note: " " })).code).toBe("P0001")
    await lab.good(admin2, "connect_appeal_decide", { p_id: appeal.id, p_grant: true, p_note: "You are right, sorry." })
    expect(await lab.good(target, "connect_standing")).toMatchObject({ restricted: false, reason: null, appeals: [{ status: "granted", note: "You are right, sorry." }] })
    expect(await lab.person(stranger, target.slug)).not.toBeNull()
  })
  it("a suspended person can read why and appeal; a super admin may decide on their own decision", async () => {
    const args = { p_user: target.id, p_kind: "suspension", p_on: true, p_reason: "Serious and repeated abuse." }
    for (const who of [moderator, editor, stranger]) await lab.refused(who, "connect_restrict", args)
    expect(await lab.refused(boss, "connect_restrict", args, "42501", "aal1")).toBe("MFA_REQUIRED")
    await lab.good(boss, "connect_restrict", args)
    expect(await lab.person(stranger, target.slug)).toBeNull()
    expect(await lab.good(target, "connect_standing")).toMatchObject({ suspended: true, reason: "Serious and repeated abuse." })
    await lab.good(target, "connect_appeal", { p_message: "Please look at my account once more." })
    const [appeal] = await lab.good(boss, "connect_appeal_list", { p_status: "open" })
    await lab.good(boss, "connect_appeal_decide", { p_id: appeal.id, p_grant: true, p_note: "Lifted after a talk." })
    expect((await lab.good(target, "connect_standing")).suspended).toBe(false)
  })
  it("staff decisions are in the log, which only admins read", async () => {
    const actions = (await lab.good(admin, "research_audit")).map((l: any) => l.action)
    for (const a of ["connect.restriction_set", "connect.restriction_lifted", "connect.suspension_set", "connect.appeal_granted"]) expect(actions).toContain(a)
    for (const who of [moderator, editor, stranger]) await lab.refused(who, "research_audit")
  })
})

describe("projects", () => {
  const idea = (over: object = {}) => ({ title: "Counting lanterns by night", summary: "A made-up project to test how people work together.", objectives: ["Count them twice"], expertise: ["Counting"], systems: ["kp"], roles: [{ name: "Counter", about: "Counts" }, { name: "Writer" }], ...over })
  const idOf = async (slug: string) => (await lab.sql(`select id from connect_projects where slug = '${slug}'`))[0].id as string
  let slug: string, id: string, worker: Member

  it("stay unseen until staff approved them, and nobody approves their own", async () => {
    worker = await lab.member("Wes Worker")
    slug = await lab.good(lead, "connect_project_save", { p_id: null, p: idea(), p_submit: false })
    id = await idOf(slug)
    for (const who of ["guest", stranger, admin] as const) expect(await lab.good(who, "connect_project", { p_slug: slug })).toBeNull()
    expect((await lab.good(admin, "connect_project_desk", { p_status: "all" }))).toEqual([])
    expect((await lab.call(lead, "connect_project_save", { p_id: id, p: idea({ roles: [] }), p_submit: true })).code).toBe("P0001")
    await lab.good(lead, "connect_project_save", { p_id: id, p: idea(), p_submit: true })
    expect((await lab.good("guest", "connect_projects", { p: {} })).total).toBe(0)
    for (const who of [lead, stranger]) await lab.refused(who, "connect_project_desk", { p_status: "all" })
    for (const who of [lead, stranger, moderator, editor]) await lab.refused(who, "connect_project_decide", { p_id: id, p_action: "approve", p_note: null })
    await lab.refused(moderator, "connect_project_decide", { p_id: id, p_action: "reject", p_note: "No" })
    const own = await idOf(await lab.good(admin, "connect_project_save", { p_id: null, p: idea({ title: "An admin's own project" }), p_submit: true }))
    await lab.refused(admin, "connect_project_decide", { p_id: own, p_action: "approve", p_note: null })
    expect((await lab.call(lead, "connect_project_status", { p_id: id, p_status: "open" })).code).toBe("P0001")
    await lab.good(admin, "connect_project_decide", { p_id: id, p_action: "approve", p_note: null })
    expect((await lab.good("guest", "connect_projects", { p: { system: "kp", q: "lanterns" } })).items[0].lead).toEqual({ name: "Lea Lead", slug: lead.slug, identity: false })
    expect((await lab.notes(lead))[0].kind).toBe("project_decision_open")
  })
  it("a listed project can't be rewritten without a new check", async () => {
    await lab.refused(stranger, "connect_project_save", { p_id: id, p: idea(), p_submit: true })
    await lab.good(lead, "connect_project_save", { p_id: id, p: idea({ summary: "Something entirely different from before." }), p_submit: true })
    expect(await lab.good("guest", "connect_project", { p_slug: slug })).toBeNull()
    await lab.good(admin, "connect_project_decide", { p_id: id, p_action: "approve", p_note: null })
  })
  it("applications reach the lead only, and only the lead answers them", async () => {
    expect((await lab.call(worker, "connect_project_apply", { p_id: id, p_role: "Emperor", p_note: null })).code).toBe("P0001")
    expect((await lab.call(lead, "connect_project_apply", { p_id: id, p_role: "Counter", p_note: null })).code).toBe("P0001")
    await lab.good(worker, "connect_project_apply", { p_id: id, p_role: "Counter", p_note: "I count well, private words." })
    await lab.good(stranger, "connect_project_apply", { p_id: id, p_role: null, p_note: "Interest carries no text" })
    for (const who of ["guest", stranger, friend, admin] as const) expect((await lab.call(who, "connect_project", { p_slug: slug })).raw).not.toMatch(/private words|Wes Worker/)
    const { queue } = await lab.good(lead, "connect_project", { p_slug: slug })
    expect(queue.map((q: any) => [q.name, q.state, q.note]).sort()).toEqual([["Sam Stranger", "interested", null], ["Wes Worker", "applied", "I count well, private words."]])
    await lab.refused(worker, "connect_project_person", { p_id: id, p_user: worker.id, p_accept: true })
    await lab.good(lead, "connect_project_person", { p_id: id, p_user: worker.id, p_accept: true })
    await lab.good(lead, "connect_project_person", { p_id: id, p_user: stranger.id, p_accept: false })
    expect((await lab.call(stranger, "connect_project_apply", { p_id: id, p_role: null, p_note: null })).code).toBe("P0001")
    expect((await lab.notes(worker))[0].kind).toBe("project_answer")
    expect((await lab.good("guest", "connect_project", { p_slug: slug })).people.map((p: any) => p.name)).toEqual(["Wes Worker"])
  })
  it("only people who follow each other with the lead can be invited, and only they can accept", async () => {
    expect((await lab.call(lead, "connect_project_invite", { p_id: id, p_user: admin2.id, p_role: "Writer" })).message).toMatch(/follow you/)
    await lab.refused(worker, "connect_project_invite", { p_id: id, p_user: friend.id, p_role: "Writer" })
    await lab.good(lead, "connect_project_invite", { p_id: id, p_user: friend.id, p_role: "Writer" })
    expect((await lab.call(lead, "connect_project_person", { p_id: id, p_user: friend.id, p_accept: true })).code).toBe("P0001")
    expect((await lab.call(worker, "connect_project_reply", { p_id: id, p_accept: true })).code).toBe("P0001")
    await lab.good(friend, "connect_project_reply", { p_id: id, p_accept: true })
  })
  it("a credit counts after the contributor confirmed it and the project is done; nobody confirms for them", async () => {
    const credit = (who: User) => lab.call(who, "connect_project_credit", { p_id: id, p_user: worker.id, p_credits: ["investigation", "writing"] })
    expect((await credit(lead)).code).toBe("P0001")
    await lab.good(lead, "connect_project_status", { p_id: id, p_status: "active" })
    expect((await credit(worker)).code).toBe("42501")
    expect((await credit(lead)).code).toBeUndefined()
    expect((await lab.call(lead, "connect_project_credit", { p_id: id, p_user: worker.id, p_credits: ["genius"] })).code).toBe("23514")
    const shown = async () => (await lab.person("guest", worker.slug))
    expect((await shown()).projects).toEqual([])
    await lab.good(worker, "connect_project_credit_confirm", { p_id: id, p_on: true })
    expect((await shown()).projects[0]).toMatchObject({ title: "Counting lanterns by night", lead: false, credits: ["investigation", "writing"] })
    expect((await shown()).achievements).toEqual([])
    await lab.refused(worker, "connect_project_status", { p_id: id, p_status: "completed" })
    await lab.good(lead, "connect_project_status", { p_id: id, p_status: "completed" })
    expect((await shown()).achievements.map((a: any) => a.key)).toEqual(["project_credit"])
    expect((await lab.person("guest", lead.slug)).achievements.map((a: any) => a.key)).toEqual(["led_project"])
    await credit(lead)
    expect((await shown()).achievements).toEqual([])
  })
  it("a block keeps the two out of each other's projects, and staff can take a listing down", async () => {
    await lab.good(lead, "research_block", { p_researcher: stranger.id, p_on: true })
    expect(await lab.good(stranger, "connect_project", { p_slug: slug })).toBeNull()
    expect((await lab.good(stranger, "connect_projects", { p: {} })).total).toBe(0)
    await lab.refused(editor, "connect_project_decide", { p_id: id, p_action: "remove", p_note: "Not suitable" })
    await lab.good(admin, "connect_project_decide", { p_id: id, p_action: "remove", p_note: "Not suitable" })
    expect(await lab.good("guest", "connect_project", { p_slug: slug })).toBeNull()
  })
})

describe("research", () => {
  it("published work, co-authors and achievements come from the records, and followers hear about new articles", async () => {
    const [one, two, fan] = [await lab.member("Ona Author"), await lab.member("Tov Author"), await lab.member("Fan Reader")]
    await lab.good(fan, "research_follow", { p_researcher: one.id, p_on: true })
    await lab.sql(`with p as (insert into research_papers (slug, owner_id, status, title, published_at, peer_reviewed) values ('made-up-paper', '${one.id}', 'published', 'A made-up paper', now(), true), ('made-up-draft', '${one.id}', 'draft', 'A secret draft', null, false) returning id)
      insert into research_authors (paper_id, position, user_id, name, consent) select id, 1, '${one.id}'::uuid, 'Ona Author', 'confirmed' from p union all select id, 2, '${two.id}'::uuid, 'Tov Author', 'confirmed' from p`)
    const seen = await lab.person("guest", one.slug)
    expect(seen.publications.map((p: any) => p.title)).toEqual(["A made-up paper"])
    expect(seen.publications[0].authors.map((a: any) => a.profile)).toEqual([one.slug, two.slug])
    expect(seen.coauthors).toEqual([{ name: "Tov Author", slug: two.slug, papers: 1 }])
    expect(seen.achievements.map((a: any) => a.key).sort()).toEqual(["first_paper", "peer_reviewed"])
    await lab.good(one, "research_join", { p_name: "Ona Author" })
    const post = await lab.good(one, "research_post_save", { p_id: null, p: { title: "A made-up article", summary: "About lanterns and tides.", body: "Some words about lanterns. ".repeat(20) }, p_submit: true })
    expect((await lab.notes(fan)).length).toBe(0)
    await lab.good(admin, "research_post_decide", { p_id: post, p_action: "publish", p_note: null })
    expect((await lab.notes(fan)).map((n) => [n.kind, n.title])).toEqual([["new_article", "A made-up article"]])
    expect((await lab.person("guest", one.slug)).posts.map((p: any) => p.title)).toEqual(["A made-up article"])
    // Suspended: the name stays on the paper, the link to the profile goes.
    await lab.sql(`update profiles set status = 'suspended' where id = '${two.id}'`)
    expect((await lab.person("guest", one.slug)).publications[0].authors.map((a: any) => a.profile)).toEqual([one.slug, null])
  })
})
