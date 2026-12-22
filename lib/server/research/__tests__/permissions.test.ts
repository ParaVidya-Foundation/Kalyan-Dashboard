import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { PUBLISHABLE_KEY, SECRET_KEY, startLocalSupabase } from "@/test/support/local-supabase"

/**
 * Who may do what, asked of a real Postgres with the real migrations, through the same calls a
 * person with a stolen or hand-made request could make. The pages and routes are not involved:
 * whatever they get wrong, these answers hold.
 */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

type Local = Awaited<ReturnType<typeof startLocalSupabase>>
type User = Awaited<ReturnType<Local["createUser"]>>
type Who = User | "guest" | "server"
type Reply = { data: any; code?: string; message?: string }

let local: Local
let author: User, coauthor: User, stranger: User, rev1: User, rev2: User, moderator: User, editor: User, admin: User, boss: User, suspended: User

async function call(who: Who, fn: string, args: object = {}, aal = "aal2"): Promise<Reply> {
  const key = who === "server" ? SECRET_KEY : PUBLISHABLE_KEY
  const headers: Record<string, string> = { apikey: key, "content-type": "application/json" }
  if (typeof who === "object") headers.authorization = `Bearer ${local.token(who, aal)}`
  const response = await fetch(`${local.url}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args) })
  const text = await response.text()
  const body = text ? JSON.parse(text) : null
  return response.ok ? { data: body } : { data: null, code: body.code, message: body.message }
}
async function good(who: Who, fn: string, args: object = {}, aal?: string) {
  const reply = await call(who, fn, args, aal)
  expect(reply.message, fn).toBeUndefined()
  return reply.data
}
async function refused(who: Who, fn: string, args: object = {}, aal?: string) {
  const reply = await call(who, fn, args, aal)
  expect([fn, reply.code]).toEqual([fn, "42501"])
  return reply.message
}

const draft = (over: object = {}) => ({
  title: "Lantern charts and the seventh house", abstract: "A made-up abstract for a test. ".repeat(5), keywords: ["lantern", "seventh house", "test"], type: "empirical", categories: ["parashari"], tags: [],
  language: "en", licence: "cc-by-4.0", methodology: { ayanamsha: "Lahiri" }, references: [], funding: null, competingInterests: null, aiUsed: false, aiStatement: null,
  authors: [{ me: true, name: "Asha Test" }, { name: "Bela Test", email: coauthor.email }], ...over,
})
const declaration = { original: true, rights: true, ethics: true, holder: "Asha Test" }

/** What the server does with an upload, without drawing a real PDF (files.test.ts does that). */
async function addFile(paper: string, by: User, pages = 5, scan = "none") {
  const version = await good(by, "research_version_start", { p_paper: paper, p_note: "Test file" })
  await local.pg.query(`update research_versions set status = 'processing', page_count = ${pages}, pages_done = ${pages}, scan = '${scan}', original_path = 'papers/${version}/original.pdf', bytes = 10 where id = '${version}'`)
  await local.pg.query(`insert into research_pages select '${version}', n, 'Text of page ' || n, 100, 140 from generate_series(1, ${pages}) n`)
  await good("server", "research_version_ready", { p_version: version })
  return version as string
}
async function submitted(over: object = {}) {
  const id: string = await good(author, "research_draft_save", { p_id: null, p: draft(over) })
  await addFile(id, author)
  await good(author, "research_declare", { p_id: id, p: declaration })
  await good(author, "research_submit", { p_id: id, p_message: null })
  return id
}
const agree = async (paper: string) => {
  const mine = await good(coauthor, "research_mine")
  await good(coauthor, "research_consent", { p_author: mine.consents.find((c: any) => c.paper === paper).id, p_agree: true, p_note: null })
}
const decide = (who: User, id: string, action: string, message: string | null = null, internal: string | null = null) => call(who, "research_decide", { p_id: id, p_action: action, p_message: message, p_internal: internal })
const status = async (id: string) => (await local.pg.query<{ status: string }>(`select status from research_papers where id = '${id}'`)).rows[0].status
const slugOf = async (id: string) => (await local.pg.query<{ slug: string }>(`select slug from research_papers where id = '${id}'`)).rows[0].slug
async function published(over: object = {}) {
  const id = await submitted(over)
  await agree(id)
  await good(admin, "research_decide", { p_id: id, p_action: "screen" })
  await good(admin, "research_decide", { p_id: id, p_action: "approve" })
  await good(admin, "research_decide", { p_id: id, p_action: "publish" })
  return id
}
async function review(paper: string, reviewer: User) {
  await good(editor, "research_assign", { p_paper: paper, p_reviewer: reviewer.id, p_due: null })
  const task = (await good(reviewer, "research_mine")).reviews.find((r: any) => r.status === "invited")
  await good(reviewer, "research_review_answer", { p_id: task.id, p_accept: true, p_no_conflict: true })
  await good(reviewer, "research_review_send", { p_id: task.id, p: { recommendation: "minor", commentsAuthor: "Careful work with clear steps. ".repeat(6), commentsEditor: "Only for the editor." } })
}

beforeAll(async () => {
  local = await startLocalSupabase()
  const make = (name: string, role?: any) => local.createUser(`${name}@kalyan.test`, role && { role })
  ;[author, coauthor, stranger, suspended] = [await make("author"), await make("coauthor"), await make("stranger"), await make("suspended")]
  ;[rev1, rev2, moderator, editor, admin, boss] = [await make("rev1", "reviewer"), await make("rev2", "reviewer"), await make("moderator", "moderator"), await make("editor", "editor"), await make("admin", "admin"), await make("boss", "super_admin")]
  await local.pg.query(`update profiles set status = 'suspended' where id = '${suspended.id}'`)
  await good(author, "research_join", { p_name: "Asha Test" })
  // The daily limits are tested on their own.
  await local.pg.exec("create or replace function private.research_throttle(p_action text, p_max integer, p_seconds integer) returns void language sql as $$ select null::void $$;")
})
afterAll(() => local?.close())

describe("tables", () => {
  it("can't be read or written directly by anyone but the server, and by it only where files are processed", async () => {
    const tables = (await local.pg.query<{ t: string }>("select tablename as t from pg_tables where schemaname = 'public' and (tablename like 'research%')")).rows.map((r) => r.t)
    expect(tables.length).toBe(22)
    for (const t of tables) {
      for (const who of ["guest", boss] as Who[]) {
        const headers: Record<string, string> = { apikey: PUBLISHABLE_KEY, ...(typeof who === "object" ? { authorization: `Bearer ${local.token(who, "aal2")}` } : {}) }
        for (const method of ["GET", "DELETE"]) expect((await fetch(`${local.url}/rest/v1/${t}?select=*`, { method, headers })).status, `${method} ${t}`).toBe(403)
      }
      const rls = await local.pg.query<{ on: boolean }>(`select relrowsecurity as on from pg_class where oid = 'public.${t}'::regclass`)
      expect(rls.rows[0].on, t).toBe(true)
    }
    const server = (await local.pg.query<{ t: string; p: string }>("select table_name as t, string_agg(privilege_type, ',' order by privilege_type) as p from information_schema.role_table_grants where grantee = 'service_role' and table_name like 'research%' group by 1 order by 1")).rows
    expect(server).toEqual([{ t: "research_pages", p: "DELETE,INSERT,SELECT" }, { t: "research_supplements", p: "DELETE,INSERT,SELECT" }, { t: "research_versions", p: "SELECT,UPDATE" }])
  })
  it("keeps the bucket private, with no policy that opens it", async () => {
    expect((await local.pg.query("select public from storage.buckets where id = 'research'")).rows).toEqual([{ public: false }])
    expect((await local.pg.query("select 1 from pg_policies where schemaname = 'storage' and (qual like '%research%' or with_check like '%research%')")).rows).toEqual([])
  })
})

describe("every function, for every kind of visitor", () => {
  const none = "00000000-0000-4000-8000-000000000000"
  /** Arguments that pass the types, so that a refusal is about the person. */
  const ARGS: Record<string, object> = {
    research_search: { p: {} }, research_paper: { p_slug: "x" }, research_page: { p_paper: none, p_page: 1 }, research_people: { p: {} }, research_person: { p_slug: "x" }, research_post: { p_slug: "x" },
    research_bookmark: { p_paper: none, p_on: true }, research_progress: { p_paper: none, p_page: 1 }, research_follow: { p_researcher: none, p_on: true }, research_block: { p_researcher: none, p_on: true },
    research_report: { p: {} }, research_report_guest: { p: {}, p_key: "k" }, research_join: { p_name: "No One" }, research_profile_save: { p: {} }, research_draft_save: { p_id: null, p: {} }, research_declare: { p_id: none, p: {} },
    research_version_start: { p_paper: none, p_note: null }, research_version_mine: { p_version: none }, research_supplement_allowed: { p_paper: none }, research_supplement_remove: { p_id: none }, research_file: { p_paper: none },
    research_submit: { p_id: none, p_message: null }, research_withdraw: { p_id: none, p_message: null }, research_consent: { p_author: none, p_agree: true, p_note: null }, research_submission: { p_id: none },
    research_post_save: { p_id: null, p: {}, p_submit: false }, research_post_mine: { p_id: none }, research_review: { p_id: none }, research_review_answer: { p_id: none, p_accept: true, p_no_conflict: true }, research_review_send: { p_id: none, p: {} },
    research_desk: { p: { status: "all" } }, research_decide: { p_id: none, p_action: "screen" }, research_reviewer_list: { p_paper: none }, research_assign: { p_paper: none, p_reviewer: none, p_due: null }, research_unassign: { p_review: none },
    research_consent_record: { p_author: none, p_note: "In the files" }, research_correct: { p_paper: none, p_kind: "correction", p_body: "Ten letters" }, research_post_decide: { p_id: none, p_action: "publish", p_note: null },
    research_people_admin: { p_q: "" }, research_person_set: { p_user: none, p_what: "identity", p_on: true }, research_role_set: { p_user: none, p_role: "editor", p_on: true }, research_report_list: { p_status: "all" },
    research_report_set: { p_id: none, p_status: "open", p_resolution: null }, research_settings_save: { p: {} }, research_policy_save: { p: {} }, research_term_save: { p_kind: "tag", p: {} },
    research_version_ready: { p_version: none }, research_read_add: { p_paper: none, p_reader: "a".repeat(32) }, research_take: { p_key: "k", p_max: 1, p_seconds: 60 },
  }
  const PUBLIC = ["research_facets", "research_search", "research_paper", "research_page", "research_policy_list", "research_people", "research_person", "research_post"]
  const SERVER = ["research_version_ready", "research_read_add", "research_take", "research_report_guest", "research_sitemap"]
  /** Staff functions that only read or that ask for the permission before anything else, and who holds it. */
  const STAFF: Record<string, () => User[]> = {
    research_desk: () => [moderator, editor, admin, boss], research_report_list: () => [moderator, editor, admin, boss], research_overview: () => [moderator, editor, admin, boss], research_post_desk: () => [moderator, editor, admin, boss],
    research_settings_read: () => [editor, admin, boss], research_reviewer_list: () => [editor, admin, boss], research_people_admin: () => [admin, boss], research_audit: () => [admin, boss],
  }
  const all = async () => (await local.pg.query<{ f: string }>("select proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and proname like 'research%' order by 1")).rows.map((r) => r.f)

  it("guests reach the public functions and nothing else; helpers can't be called at all", async () => {
    for (const f of await all()) {
      const reply = await call("guest", f, ARGS[f])
      if (PUBLIC.includes(f)) expect([f, reply.code]).toEqual([f, undefined])
      else expect([f, reply.code]).toEqual([f, "42501"])
    }
    const open = await local.pg.query("select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'private' and p.proname like 'research%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))")
    expect(open.rows).toEqual([])
  })
  it("signed-in people, even a super admin, can't call the server's functions", async () => {
    for (const f of SERVER) for (const who of [stranger, boss]) await refused(who, f, ARGS[f])
  })
  it("staff functions answer the roles that hold the permission, and refuse all others", async () => {
    const everyone = { stranger, author, rev1, moderator, editor, admin, boss, suspended }
    for (const [f, allowed] of Object.entries(STAFF)) {
      for (const [name, who] of Object.entries(everyone)) {
        const reply = await call(who, f, ARGS[f])
        expect([f, name, reply.code]).toEqual([f, name, allowed().includes(who) ? undefined : "42501"])
      }
    }
  })
  it("an ordinary reader is refused every change that belongs to staff, reviewers or authors", async () => {
    const mine = ["research_me", "research_mine", "research_shelf", "research_join", "research_bookmark", "research_follow", "research_block", "research_report", "research_history_clear", "research_notification_list", "research_progress", "research_profile_save"]
    const empty = ["research_submission", "research_review", "research_post_mine", "research_version_mine"]
    for (const f of await all()) {
      if (PUBLIC.includes(f) || mine.includes(f)) continue
      const reply = await call(stranger, f, ARGS[f])
      if (empty.includes(f)) expect([f, reply.data]).toEqual([f, null])
      else if (f === "research_file") expect(reply.data.reason).toBe("missing")
      else expect([f, reply.code]).toEqual([f, "42501"])
    }
  })
  it("a suspended account can do nothing that needs an account", async () => {
    for (const f of await all()) {
      if (PUBLIC.includes(f) || ["research_me", "research_progress", "research_history_clear", "research_submission", "research_review", "research_post_mine", "research_version_mine", "research_file"].includes(f)) continue
      await refused(suspended, f, ARGS[f])
    }
    expect(await good(suspended, "research_me")).toBeNull()
    expect((await good(suspended, "research_file", { p_paper: none })).reason).toBe("sign-in")
  })
  it("staff need two-step sign-in; reviewers and authors don't", async () => {
    for (const who of [moderator, editor, admin, boss]) expect(await refused(who, "research_desk", { p: { status: "all" } }, "aal1")).toBe("MFA_REQUIRED")
    expect((await good(admin, "research_me", {}, "aal1")).needsMfa).toBe(true)
    expect((await good(admin, "research_me", {}, "aal2")).needsMfa).toBe(false)
    expect(await refused(boss, "research_role_set", { p_user: stranger.id, p_role: "editor", p_on: true }, "aal1")).toBe("MFA_REQUIRED")
    await good(rev1, "research_mine", {}, "aal1")
  })
})

describe("drafts and submissions", () => {
  let paper: string
  beforeAll(async () => void (paper = await good(author, "research_draft_save", { p_id: null, p: draft({ title: "A private draft about lanterns" }) })))

  it("belong to their author: not to strangers, nor to staff", async () => {
    for (const who of [stranger, rev1, moderator, editor, admin, boss]) {
      expect(await good(who, "research_submission", { p_id: paper })).toBeNull()
      await refused(who, "research_draft_save", { p_id: paper, p: draft({ title: "Taken over" }) })
      await refused(who, "research_version_start", { p_paper: paper, p_note: null })
      await refused(who, "research_withdraw", { p_id: paper, p_message: null })
    }
    expect((await decide(admin, paper, "screen")).code).toBe("42501")
    const desk = await good(admin, "research_desk", { p: { status: "all" } })
    expect(desk.items.some((p: any) => p.id === paper)).toBe(false)
  })
  it("can't be submitted while something is missing, or with invented categories", async () => {
    expect((await good(author, "research_submission", { p_id: paper })).missing.sort()).toEqual(["declarations", "pdf"])
    expect((await call(author, "research_submit", { p_id: paper, p_message: null })).code).toBe("P0001")
    expect((await call(author, "research_draft_save", { p_id: paper, p: draft({ categories: ["made-up"] }) })).message).toMatch(/from the list/)
    expect((await call(author, "research_declare", { p_id: paper, p: { ...declaration, rights: false } })).code).toBe("P0001")
    expect((await call(author, "research_draft_save", { p_id: null, p: draft({ authors: [{ name: "Someone Else" }] }) })).message).toMatch(/one of the authors/)
  })
  it("a file belongs to the person who started the upload", async () => {
    const version = await good(author, "research_version_start", { p_paper: paper, p_note: null })
    expect((await good(author, "research_version_mine", { p_version: version })).id).toBe(version)
    for (const who of [stranger, coauthor, admin]) expect(await good(who, "research_version_mine", { p_version: version })).toBeNull()
  })
  it("an author can't give themselves consent, approval, publication or the peer-review label", async () => {
    const id = await submitted({ title: "Self service attempt", peerReviewed: true, status: "published" })
    expect(await status(id)).toBe("submitted")
    for (const action of ["screen", "approve", "publish", "publish_direct", "restore"]) expect((await decide(author, id, action, "x", "x")).code).toBe("42501")
    const other = (await good(author, "research_submission", { p_id: id })).authors.find((a: any) => !a.me)
    await refused(author, "research_consent", { p_author: other.id, p_agree: true, p_note: null })
    await refused(stranger, "research_consent", { p_author: other.id, p_agree: true, p_note: null })
    // Nothing can be changed while the editors have it.
    await refused(author, "research_draft_save", { p_id: id, p: draft() })
    await good(author, "research_withdraw", { p_id: id, p_message: "Changed my mind" })
    expect(await status(id)).toBe("withdrawn")
  })
  it("agreement by address needs a confirmed address, and is lost when the person changes", async () => {
    const id = await submitted({ title: "Consent and confirmed addresses" })
    await local.pg.query(`update auth.users set email_confirmed_at = null where id = '${coauthor.id}'`)
    expect((await good(coauthor, "research_mine")).consents).toEqual([])
    await local.pg.query(`update auth.users set email_confirmed_at = now() where id = '${coauthor.id}'`)
    await agree(id)
    await good(editor, "research_decide", { p_id: id, p_action: "revise", p_message: "Please correct a name." })
    const authors = (await good(author, "research_submission", { p_id: id })).authors
    await good(author, "research_draft_save", { p_id: id, p: draft({ title: "Consent and confirmed addresses", authors: authors.map((a: any) => ({ ...a, name: a.me ? a.name : "Someone New" })) }) })
    expect((await good(author, "research_submission", { p_id: id })).authors.map((a: any) => a.consent)).toEqual(["confirmed", "pending"])
  })
  it("addresses, internal notes and reviewers' names stay with the people they are for", async () => {
    const id = await submitted({ title: "What each person can see" })
    await good(editor, "research_decide", { p_id: id, p_action: "review", p_internal: "SECRET-NOTE" })
    await review(id, rev1)
    const seen = JSON.stringify(await good(author, "research_submission", { p_id: id }))
    for (const hidden of ["SECRET-NOTE", "Careful work", "reviewer_", rev1.id]) expect(seen).not.toContain(hidden)
    const reviewer = JSON.stringify(await good(rev1, "research_submission", { p_id: id }))
    for (const hidden of ["SECRET-NOTE", author.email, coauthor.email]) expect(reviewer).not.toContain(hidden)
    expect(await good(rev2, "research_submission", { p_id: id })).toBeNull()
    await good(editor, "research_decide", { p_id: id, p_action: "revise", p_message: "Please see the report." })
    const after = JSON.stringify(await good(author, "research_submission", { p_id: id }))
    expect(after).toContain("Careful work")
    for (const hidden of ["SECRET-NOTE", "Only for the editor", rev1.id]) expect(after).not.toContain(hidden)
  })
})

describe("decisions", () => {
  it("a moderator screens, an editor reviews and rejects, only an admin approves and publishes", async () => {
    const id = await submitted({ title: "Who decides what" })
    for (const who of [stranger, rev1]) expect((await decide(who, id, "screen")).code).toBe("42501")
    for (const action of ["review", "reject", "approve", "publish", "publish_direct"]) expect((await decide(moderator, id, action, "x", "x")).code, action).toBe("42501")
    await good(moderator, "research_decide", { p_id: id, p_action: "screen" })
    for (const action of ["approve", "publish", "publish_direct"]) expect((await decide(editor, id, action, "x", "x")).code, action).toBe("42501")
    expect((await decide(editor, id, "reject")).message).toMatch(/explain/)
    // Not before approval, and not without the co-author.
    expect((await decide(admin, id, "publish")).code).toBe("P0001")
    await good(admin, "research_decide", { p_id: id, p_action: "approve" })
    expect((await decide(admin, id, "publish")).message).toMatch(/co-author/)
    await agree(id)
    expect(await good(admin, "research_decide", { p_id: id, p_action: "publish" })).toBe("published")
    const log = await good(boss, "research_audit")
    expect(log.filter((l: any) => l.targetId === id).map((l: any) => l.action)).toEqual(["research.publish", "research.approve", "research.screen"])
  })
  it("nobody decides on their own paper; an admin may publish it directly, never as peer reviewed", async () => {
    const own = await good(admin, "research_draft_save", { p_id: null, p: draft({ title: "An admin writes a paper", authors: [{ me: true, name: "Admin Test" }] }) })
    await addFile(own, admin)
    await good(admin, "research_declare", { p_id: own, p: declaration })
    await good(admin, "research_submit", { p_id: own, p_message: null })
    for (const action of ["screen", "approve", "reject"]) expect((await decide(admin, own, action, "x")).code).toBe("42501")
    await refused(admin, "research_assign", { p_paper: own, p_reviewer: rev1.id, p_due: null })
    expect((await decide(admin, own, "publish_direct")).message).toMatch(/why/)
    await good(admin, "research_decide", { p_id: own, p_action: "publish_direct", p_internal: "Policy note by the editors" })
    expect((await good("guest", "research_paper", { p_slug: await slugOf(own) })).peerReviewed).toBe(false)
  })
  it("an infected file never gets out, and an unscanned one doesn't when a scan is required", async () => {
    const id = await submitted({ title: "Scanner rules" })
    await agree(id)
    await good(admin, "research_decide", { p_id: id, p_action: "screen" })
    await good(admin, "research_decide", { p_id: id, p_action: "approve" })
    await local.pg.query("update research_settings set require_scan = true")
    expect((await decide(admin, id, "publish")).message).toMatch(/malware/)
    await local.pg.query("update research_settings set require_scan = false")
    await local.pg.query(`update research_versions set scan = 'infected' where paper_id = '${id}'`)
    expect((await decide(admin, id, "publish")).message).toMatch(/malware/)
  })
  it("a new file after approval needs a new approval", async () => {
    const id = await submitted({ title: "Swapped after approval" })
    await agree(id)
    await good(admin, "research_decide", { p_id: id, p_action: "screen" })
    await good(admin, "research_decide", { p_id: id, p_action: "approve" })
    await addFile(id, editor)
    expect(await status(id)).toBe("review")
  })
})

describe("the words Peer reviewed", () => {
  const label = async (id: string) => (await good("guest", "research_paper", { p_slug: await slugOf(id) })).peerReviewed
  const toReview = async (title: string) => {
    const id = await submitted({ title })
    await agree(id)
    await good(editor, "research_decide", { p_id: id, p_action: "review" })
    return id
  }
  it("need two independent reports, then an approval", async () => {
    const id = await toReview("Reviewed by two people")
    await review(id, rev1)
    await review(id, rev2)
    await good(admin, "research_decide", { p_id: id, p_action: "approve" })
    await good(admin, "research_decide", { p_id: id, p_action: "publish" })
    expect(await label(id)).toBe(true)
    // A later version starts again without the label.
    await addFile(id, author)
    await good(admin, "research_decide", { p_id: id, p_action: "publish_version" })
    const now = await good("guest", "research_paper", { p_slug: await slugOf(id) })
    expect([now.peerReviewed, now.version, now.versions.map((v: any) => v.peerReviewed)]).toEqual([false, 2, [false, true]])
  })
  it("are not given for one report, for none, or for skipping the approval", async () => {
    const one = await toReview("Reviewed by one person")
    await review(one, rev1)
    await good(admin, "research_decide", { p_id: one, p_action: "approve" })
    await good(admin, "research_decide", { p_id: one, p_action: "publish" })
    expect(await label(one)).toBe(false)
    const skipped = await toReview("Two reports but no approval")
    await review(skipped, rev1)
    await review(skipped, rev2)
    await good(admin, "research_decide", { p_id: skipped, p_action: "publish_direct", p_internal: "Skipped on purpose" })
    expect(await label(skipped)).toBe(false)
  })
  it("reviewers are never authors, never the person assigning, and must declare no conflict", async () => {
    const id = await toReview("Choosing reviewers")
    await local.pg.query(`insert into user_roles (user_id, role) values ('${coauthor.id}', 'reviewer'), ('${editor.id}', 'reviewer')`)
    for (const who of [coauthor, editor, stranger]) expect((await call(editor, "research_assign", { p_paper: id, p_reviewer: who.id, p_due: null })).code).toBe("P0001")
    expect((await good(editor, "research_reviewer_list", { p_paper: id })).map((r: any) => r.id).sort()).toEqual([rev1.id, rev2.id].sort())
    await local.pg.query(`delete from user_roles where role = 'reviewer' and user_id in ('${coauthor.id}', '${editor.id}')`)
    await good(editor, "research_assign", { p_paper: id, p_reviewer: rev1.id, p_due: "2027-01-15" })
    const task = (await good(rev1, "research_mine")).reviews.find((r: any) => r.status === "invited")
    expect((await call(rev1, "research_review_answer", { p_id: task.id, p_accept: true, p_no_conflict: false })).message).toMatch(/conflict/)
    // Another reviewer's invitation, by its id.
    expect(await good(rev2, "research_review", { p_id: task.id })).toBeNull()
    await refused(rev2, "research_review_answer", { p_id: task.id, p_accept: true, p_no_conflict: true })
    // The file opens only after accepting.
    const version = (await good(editor, "research_submission", { p_id: id })).currentVersion
    expect((await good(rev1, "research_page", { p_paper: id, p_page: 1, p_version: version })).allow).toBe(false)
    await good(rev1, "research_review_answer", { p_id: task.id, p_accept: true, p_no_conflict: true })
    expect((await good(rev1, "research_page", { p_paper: id, p_page: 4, p_version: version })).allow).toBe(true)
  })
})

describe("reading", () => {
  let id: string
  beforeAll(async () => void (id = await published({ title: "A published paper to read", licence: "all-rights-reserved" })))
  const page = async (who: Who, n: number, more: object = {}) => {
    const reply = await good(who, "research_page", { p_paper: id, p_page: n, ...more })
    return reply.allow ? reply.text : reply.reason
  }
  it("gives everyone two pages, and the rest to active accounts only", async () => {
    expect([await page("guest", 1), await page("guest", 2), await page("guest", 3), await page("guest", 5)]).toEqual(["Text of page 1", "Text of page 2", "sign-in", "sign-in"])
    expect([await page(stranger, 3), await page(stranger, 5)]).toEqual(["Text of page 3", "Text of page 5"])
    expect([await page(suspended, 2), await page(suspended, 3)]).toEqual(["Text of page 2", "account"])
    for (const n of [0, -1, 6, 9999]) expect(await page(stranger, n)).toBe("missing")
  })
  it("the limit holds for earlier versions, and a guest can't name an unpublished file", async () => {
    expect([await page("guest", 2, { p_no: 1 }), await page("guest", 3, { p_no: 1 })]).toEqual(["Text of page 2", "sign-in"])
    const next = await addFile(id, author)
    for (const who of ["guest", stranger] as Who[]) expect(await page(who, 1, { p_version: next })).toBe("missing")
    expect(await page(author, 5, { p_version: next })).toBe("Text of page 5")
  })
  it("the public record holds no page text, address, account, path or note", async () => {
    const text = JSON.stringify(await good("guest", "research_paper", { p_slug: await slugOf(id) }))
    for (const hidden of ["Text of page", "@kalyan.test", author.id, coauthor.id, "papers/", "original.pdf", "sha256"]) expect(text).not.toContain(hidden)
  })
  it("the original follows the licence and the scanner, and is never for guests", async () => {
    const file = async (who: Who, paper = id) => (await good(who, "research_file", { p_paper: paper })).reason ?? "file"
    await refused("guest", "research_file", { p_paper: id })
    expect(await file(stranger)).toBe("licence")
    const open = await published({ title: "Openly licensed paper" })
    expect(await file(stranger, open)).toBe("licence") // not scanned
    await local.pg.query(`update research_versions set scan = 'clean' where paper_id in ('${open}', '${id}')`)
    expect([await file(stranger, open), await file(stranger), await file(suspended, open)]).toEqual(["file", "licence", "sign-in"])
  })
  it("reads are counted once a day for each reader, and never for the authors", async () => {
    const count = async () => (await local.pg.query<{ n: number }>(`select read_count as n from research_papers where id = '${id}'`)).rows[0].n
    const read = (reader: string, user: string | null = null) => good("server", "research_read_add", { p_paper: id, p_reader: reader.repeat(32), p_user: user })
    await read("a"); await read("a"); await read("b", stranger.id); await read("c", author.id); await read("d", coauthor.id)
    expect(await count()).toBe(2)
  })
  it("an archived paper shows a notice and no pages", async () => {
    const gone = await published({ title: "Taken down later" })
    await good(admin, "research_decide", { p_id: gone, p_action: "archive", p_message: "Removed at the owner's request." })
    const record = await good("guest", "research_paper", { p_slug: await slugOf(gone) })
    expect([record.archived, record.reason, record.abstract]).toEqual([true, "Removed at the owner's request.", undefined])
    for (const who of ["guest", stranger] as Who[]) expect((await good(who, "research_page", { p_paper: gone, p_page: 1 })).allow).toBe(false)
    expect((await good("guest", "research_search", { p: { q: "taken down" } })).total).toBe(0)
  })
  it("bookmarks and history belong to one person", async () => {
    await good(stranger, "research_bookmark", { p_paper: id, p_on: true })
    await good(stranger, "research_progress", { p_paper: id, p_page: 3 })
    const shelf = await good(stranger, "research_shelf")
    expect([shelf.bookmarks.length, shelf.history[0].page]).toEqual([1, 3])
    expect(await good(rev1, "research_shelf")).toEqual({ bookmarks: [], history: [] })
    const seen = await good(stranger, "research_paper", { p_slug: await slugOf(id) })
    expect([seen.bookmarked, seen.lastPage]).toEqual([true, 3])
    await good(stranger, "research_history_clear")
    expect((await good(stranger, "research_shelf")).history).toEqual([])
  })
})

describe("search", () => {
  it("finds by word, part of a title, author and filter, and survives hostile input", async () => {
    const id = await published({ title: "Gajakesari in merchants' horoscopes", categories: ["yogas", "comparative-research"] })
    const find = async (p: object) => (await good("guest", "research_search", { p })).items.map((x: any) => x.id)
    for (const p of [{ q: "gajakesari" }, { q: "jakesa" }, { q: "merchant" }, { category: "yogas" }, { q: "asha", category: "yogas", type: "empirical", licence: "cc-by-4.0" }]) expect(await find(p)).toContain(id)
    for (const p of [{ category: "vastu" }, { q: "gajakesari", reviewed: "1" }, { q: "gajakesari", year: "1999" }]) expect(await find(p)).not.toContain(id)
    for (const q of ["'; drop table research_papers; --", "%", "_", "\\", "a & | ! ( ) :*", "\"", "<script>"]) expect(Array.isArray(await find({ q, sort: "relevance" }))).toBe(true)
    expect(await find({ q: "%" })).toEqual([])
    const facets = await good("guest", "research_facets")
    expect(facets.categories.find((c: any) => c.slug === "yogas").count).toBe(1)
  })
})

describe("people", () => {
  const profile = (over: object = {}) => ({ name: "Asha Test", headline: null, biography: "Bio", expertise: ["Dasha"], interests: [], affiliation: "Test Institute", country: null, orcid: null, links: [], isPublic: true, showMetrics: true, allowFollow: true, ...over })
  const slug = async () => (await local.pg.query<{ slug: string }>(`select slug from researchers where user_id = '${author.id}'`)).rows[0].slug
  const show = async (who: Who) => good(who, "research_person", { p_slug: await slug() })

  it("a profile is public until its owner hides it, and its numbers are real", async () => {
    expect((await show("guest")).own).toBe(false)
    await good(author, "research_profile_save", { p: profile({ isPublic: false }) })
    expect(await show("guest")).toBeNull()
    expect((await show(author)).own).toBe(true)
    await good(author, "research_profile_save", { p: profile() })
    const seen = await show("guest")
    const real = (await local.pg.query<{ n: number }>(`select count(distinct paper_id)::int as n from research_authors a join research_papers p on p.id = a.paper_id where a.user_id = '${author.id}' and p.status = 'published'`)).rows[0].n
    expect([seen.papers, seen.publications.length, seen.followers]).toEqual([real, real, 0])
    await good(author, "research_profile_save", { p: profile({ showMetrics: false }) })
    expect([(await show("guest")).reads, (await show("guest")).followers]).toEqual([null, null])
    await good(author, "research_profile_save", { p: profile() })
  })
  it("nobody verifies themselves, and a changed name loses the mark", async () => {
    for (const who of [author, moderator, editor]) await refused(who, "research_person_set", { p_user: author.id, p_what: "identity", p_on: true })
    await refused(admin, "research_person_set", { p_user: admin.id, p_what: "identity", p_on: true })
    await good(admin, "research_person_set", { p_user: author.id, p_what: "identity", p_on: true })
    expect((await show("guest")).identityVerified).toBe(true)
    await good(author, "research_profile_save", { p: profile({ name: "Somebody Famous" }) })
    expect((await show("guest")).identityVerified).toBe(false)
    await good(author, "research_profile_save", { p: profile() })
  })
  it("followers hear of a new paper once; blocking ends and prevents following", async () => {
    await good(stranger, "research_follow", { p_researcher: author.id, p_on: true })
    await published({ title: "News for followers" })
    const news = (await good(stranger, "research_notification_list")).filter((n: any) => n.title === "News for followers")
    expect(news.map((n: any) => n.kind)).toEqual(["new_paper"])
    await good(stranger, "research_join", { p_name: "Stranger Test" })
    await good(author, "research_block", { p_researcher: stranger.id, p_on: true })
    expect(await show(stranger)).toBeNull()
    expect((await call(stranger, "research_follow", { p_researcher: author.id, p_on: true })).code).toBe("P0001")
    expect((await show("guest")).followers).toBe(0)
  })
  it("roles are given by a super admin only, and never 'super_admin' from here", async () => {
    for (const who of [editor, admin]) await refused(who, "research_role_set", { p_user: stranger.id, p_role: "editor", p_on: true })
    await refused(boss, "research_role_set", { p_user: stranger.id, p_role: "super_admin", p_on: true })
    await refused(boss, "research_role_set", { p_user: boss.id, p_role: "editor", p_on: true })
    await good(boss, "research_role_set", { p_user: stranger.id, p_role: "moderator", p_on: true })
    await good(stranger, "research_desk", { p: { status: "open" } })
    await good(boss, "research_role_set", { p_user: stranger.id, p_role: "moderator", p_on: false })
    await refused(stranger, "research_desk", { p: { status: "open" } })
  })
  it("a restricted researcher can't submit, and isn't shown", async () => {
    await good(coauthor, "research_join", { p_name: "Bela Test" })
    await good(admin, "research_person_set", { p_user: coauthor.id, p_what: "restrict", p_on: true })
    await refused(coauthor, "research_draft_save", { p_id: null, p: draft() })
    await refused(coauthor, "research_post_save", { p_id: null, p: { title: "Anything" }, p_submit: false })
    await good(admin, "research_person_set", { p_user: coauthor.id, p_what: "restrict", p_on: false })
  })
})

describe("articles, reports and settings", () => {
  it("an article appears only after an admin publishes it", async () => {
    const id = await good(author, "research_post_save", { p_id: null, p: { title: "Notes on reading charts", summary: "Short notes.", body: "Plain words. ".repeat(40) }, p_submit: true })
    const slug = (await good(author, "research_post_mine", { p_id: id })).slug
    expect(await good("guest", "research_post", { p_slug: slug })).toBeNull()
    for (const who of [author, moderator, editor]) await refused(who, "research_post_decide", { p_id: id, p_action: "publish", p_note: null })
    await refused(stranger, "research_post_save", { p_id: id, p: { title: "Stolen" }, p_submit: false })
    await good(admin, "research_post_decide", { p_id: id, p_action: "publish", p_note: null })
    expect((await good("guest", "research_post", { p_slug: slug })).author.name).toBe("Asha Test")
  })
  it("rights holders report without an account, within a limit; nobody handles a report about themselves", async () => {
    const id = await published({ title: "Reported paper" })
    const p = { targetType: "paper", targetId: id, reason: "copyright", details: "Page two is copied from my own book.", contactName: "R. Holder", contactEmail: "holder@example.test" }
    await good("server", "research_report_guest", { p, p_key: "visitor" })
    expect((await call("server", "research_report_guest", { p: { ...p, contactEmail: null }, p_key: "other" })).message).toMatch(/e-mail/)
    for (let i = 0; i < 4; i++) await good("server", "research_report_guest", { p, p_key: "visitor" })
    expect((await call("server", "research_report_guest", { p, p_key: "visitor" })).code).toBe("54000")
    const [report] = await good(moderator, "research_report_list", { p_status: "copyright" })
    expect(report.contactEmail).toBe("holder@example.test")
    await local.pg.query(`insert into user_roles (user_id, role) values ('${author.id}', 'moderator')`)
    await refused(author, "research_report_set", { p_id: report.id, p_status: "dismissed", p_resolution: "Nothing here" })
    await local.pg.query(`delete from user_roles where user_id = '${author.id}' and role = 'moderator'`)
    await good(moderator, "research_report_set", { p_id: report.id, p_status: "resolved", p_resolution: "Asked the author." })
  })
  it("a retraction needs an admin, and the paper says so", async () => {
    const id = await published({ title: "To be retracted" })
    await good(editor, "research_correct", { p_paper: id, p_kind: "correction", p_body: "Table 2: the heading was wrong." })
    await refused(editor, "research_correct", { p_paper: id, p_kind: "retraction", p_body: "The data can't be traced." })
    await good(admin, "research_correct", { p_paper: id, p_kind: "retraction", p_body: "The data can't be traced." })
    const record = await good("guest", "research_paper", { p_slug: await slugOf(id) })
    expect([record.retracted, record.corrections.length]).toEqual([true, 2])
  })
  it("settings: admins only, and never fewer than two reviewers", async () => {
    const p = { submissionsOpen: true, requireStaffMfa: true, requireScan: false, minReviewers: 2, maxFileMb: 25, maxPages: 120 }
    await refused(editor, "research_settings_save", { p })
    expect((await call(admin, "research_settings_save", { p: { ...p, minReviewers: 1 } })).code).toBe("23514")
    expect(await refused(admin, "research_settings_save", { p: { ...p, requireStaffMfa: false } }, "aal1")).toBe("MFA_REQUIRED")
    await good(admin, "research_settings_save", { p: { ...p, submissionsOpen: false } })
    expect((await call(author, "research_draft_save", { p_id: null, p: draft() })).message).toMatch(/closed/)
    await good(admin, "research_settings_save", { p })
  })
})

describe("what existed before", () => {
  it("keeps its roles: new staff get none of the old permissions", async () => {
    const rows = (await local.pg.query<{ role: string; permission: string }>("select role::text, permission from role_permissions where role in ('author', 'reviewer', 'moderator', 'editor')")).rows
    expect(rows.every((r) => r.permission.startsWith("research."))).toBe(true)
  })
  it("the daily limit works", async () => {
    const take = () => good("server", "research_take", { p_key: "once", p_max: 2, p_seconds: 3600 })
    expect([await take(), await take(), await take()]).toEqual([true, true, false])
  })
})
