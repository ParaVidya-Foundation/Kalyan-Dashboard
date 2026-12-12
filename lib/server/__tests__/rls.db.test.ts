/**
 * Phase 1 integration tests: Row-Level Security, roles and audit trail on the real Supabase project.
 *
 * Run with `pnpm test:db` (not part of `pnpm test`). Needs SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY
 * and SUPABASE_SECRET_KEY in .env.local. Creates throwaway users (emails under
 * `kalyan-rls-test.invalid`, never delivered) and deletes them in afterAll.
 */
import { existsSync } from "node:fs"
import { randomUUID } from "node:crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { readSupabaseEnv } from "@/lib/server/env"

if (existsSync(".env.local")) process.loadEnvFile(".env.local")
const env = readSupabaseEnv()
const ready = env.ok && !!env.env.secretKey

const noSession = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const run = randomUUID().slice(0, 8)
const password = `T3st-${randomUUID()}`

type TestUser = { id: string; email: string; db: SupabaseClient }

describe.skipIf(!ready)("Phase 1 RLS on hosted Supabase", () => {
  let admin: SupabaseClient
  let anon: SupabaseClient
  const users: Record<"alice" | "bob" | "carol" | "dave", TestUser> = {} as never

  async function makeUser(name: keyof typeof users, meta: Record<string, string> = {}) {
    const email = `${name}-${run}@kalyan-rls-test.invalid`
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: meta,
    })
    if (error) throw error
    const db = createClient(env.ok ? env.env.url : "", env.ok ? env.env.publishableKey : "", noSession)
    const signIn = await db.auth.signInWithPassword({ email, password })
    if (signIn.error) throw signIn.error
    users[name] = { id: data.user.id, email, db }
  }

  beforeAll(async () => {
    if (!env.ok || !env.env.secretKey) return
    admin = createClient(env.env.url, env.env.secretKey, noSession)
    anon = createClient(env.env.url, env.env.publishableKey, noSession)
    await makeUser("alice", { full_name: "  Alice Test  ", avatar_url: "https://img.example/a.png" })
    await makeUser("bob", { name: "Bob Test", picture: "http://insecure.example/b.png" })
    await makeUser("carol")
    await makeUser("dave")
    // Bootstrap: Bob becomes super admin the way the Phase 5 script will (secret key).
    const { error } = await admin.from("user_roles").insert({ user_id: users.bob.id, role: "super_admin" })
    if (error) throw error
  })

  afterAll(async () => {
    if (!admin) return
    const ids = Object.values(users).map((u) => u.id)
    for (const id of ids) await admin.auth.admin.deleteUser(id)
    // Audit rows about throwaway users carry no personal data, but don't leave them behind.
    if (ids.length) await admin.from("audit_logs").delete().in("target_id", ids)
  })

  it("signup trigger creates a profile and the base role", async () => {
    const { data } = await admin.from("profiles").select("*").eq("id", users.alice.id).single()
    expect(data).toMatchObject({ display_name: "Alice Test", avatar_url: "https://img.example/a.png", status: "active" })
    const bob = await admin.from("profiles").select("display_name, avatar_url").eq("id", users.bob.id).single()
    expect(bob.data).toEqual({ display_name: "Bob Test", avatar_url: null })
    const roles = await admin.from("user_roles").select("role").eq("user_id", users.alice.id)
    expect(roles.data).toEqual([{ role: "user" }])
  })

  it("anon (publishable key, no session) can read nothing", async () => {
    for (const table of ["profiles", "user_roles", "role_permissions", "audit_logs", "usage_daily"]) {
      const { data, error } = await anon.from(table).select("*").limit(1)
      expect(error?.code, table).toBe("42501")
      expect(data).toBeNull()
    }
    const rpc = await anon.rpc("admin_grant_role", { target: users.alice.id, grant_role: "admin" })
    expect(rpc.error).not.toBeNull()
  })

  it("a user sees and edits only their own profile, and only safe columns", async () => {
    const { db, id } = users.alice
    const all = await db.from("profiles").select("id")
    expect(all.data).toEqual([{ id }])

    const upd = await db.from("profiles").update({ display_name: "Al", preferences: { theme: "dark" } }).eq("id", id).select("display_name")
    expect(upd.error).toBeNull()
    expect(upd.data).toEqual([{ display_name: "Al" }])

    const other = await db.from("profiles").update({ display_name: "hax" }).eq("id", users.bob.id).select("id")
    expect(other.data).toEqual([])

    const status = await db.from("profiles").update({ status: "active" }).eq("id", id)
    expect(status.error?.code).toBe("42501")

    const badAvatar = await db.from("profiles").update({ avatar_url: "javascript:alert(1)" }).eq("id", id)
    expect(badAvatar.error?.code).toBe("23514")
  })

  it("a user cannot grant roles, write audit logs or call admin/service functions", async () => {
    const { db, id } = users.alice
    expect((await db.from("user_roles").insert({ user_id: id, role: "super_admin" })).error?.code).toBe("42501")
    expect((await db.from("audit_logs").insert({ action: "x.y" })).error?.code).toBe("42501")
    expect((await db.from("audit_logs").select("*")).data).toEqual([])
    expect((await db.from("usage_daily").select("*")).data).toEqual([])
    expect((await db.rpc("admin_grant_role", { target: id, grant_role: "admin" })).error?.message).toMatch(/Not allowed/)
    expect((await db.rpc("admin_set_account_status", { target: users.bob.id, new_status: "suspended" })).error?.message).toMatch(/Not allowed/)
    expect((await db.rpc("bump_usage", { p_metric: "x" })).error).not.toBeNull()
    const own = await db.from("user_roles").select("role")
    expect(own.data).toEqual([{ role: "user" }])
  })

  it("private helper schema is not reachable through the Data API", async () => {
    const res = await users.alice.db.schema("private" as "public").rpc("record_audit", { p_action: "a.b", p_target_type: null, p_target_id: null })
    expect(res.error).not.toBeNull()
  })

  it("super admin: reads everything, grants roles, cannot touch own roles; changes are audited", async () => {
    const { db, id } = users.bob
    const ids = Object.values(users).map((u) => u.id)
    const all = await db.from("profiles").select("id").in("id", ids)
    expect(all.data?.length).toBe(4)

    expect((await db.rpc("admin_grant_role", { target: id, grant_role: "admin" })).error?.message).toMatch(/own roles/)
    expect((await db.rpc("admin_grant_role", { target: users.carol.id, grant_role: "admin" })).error).toBeNull()

    const audit = await db.from("audit_logs").select("actor_id, action, metadata").eq("target_id", users.carol.id)
    expect(audit.data).toContainEqual({ actor_id: id, action: "role.granted", metadata: { role: "admin" } })
    expect((await db.rpc("admin_revoke_role", { target: users.carol.id, revoke_role: "user" })).error?.message).toMatch(/cannot be removed/)
  })

  it("admin: can suspend plain users but not admins or themselves; cannot grant roles", async () => {
    const { db, id } = users.carol
    expect((await db.rpc("admin_set_account_status", { target: users.bob.id, new_status: "suspended" })).error?.message).toMatch(/Only a super admin/)
    expect((await db.rpc("admin_set_account_status", { target: id, new_status: "suspended" })).error?.message).toMatch(/own account/)
    expect((await db.rpc("admin_grant_role", { target: users.dave.id, grant_role: "admin" })).error?.message).toMatch(/Not allowed/)
    expect((await db.rpc("admin_set_account_status", { target: users.dave.id, new_status: "suspended" })).error).toBeNull()

    const audit = await db.from("audit_logs").select("actor_id, metadata").eq("action", "account.status_changed").eq("target_id", users.dave.id)
    expect(audit.data).toEqual([{ actor_id: id, metadata: { from: "active", to: "suspended" } }])
  })

  it("a suspended admin loses admin powers immediately", async () => {
    expect((await users.bob.db.rpc("admin_set_account_status", { target: users.carol.id, new_status: "suspended" })).error).toBeNull()
    const seen = await users.carol.db.from("profiles").select("id")
    expect(seen.data).toEqual([{ id: users.carol.id }])
    expect((await users.carol.db.rpc("admin_set_account_status", { target: users.dave.id, new_status: "active" })).error?.message).toMatch(/Not allowed/)
  })

  it("only the service role can bump usage counters; admins can read them", async () => {
    const metric = `test.rls_${run.replace(/[^a-z]/g, "x")}` // metric names allow only a-z, _ and .
    expect((await admin.rpc("bump_usage", { p_metric: metric, p_amount: 2 })).error).toBeNull()
    expect((await admin.rpc("bump_usage", { p_metric: metric })).error).toBeNull()
    const read = await users.bob.db.from("usage_daily").select("count").eq("metric", metric)
    expect(read.data).toEqual([{ count: 3 }])
    await admin.from("usage_daily").delete().eq("metric", metric)
  })
})
