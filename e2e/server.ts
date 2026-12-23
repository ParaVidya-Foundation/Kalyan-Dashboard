import { spawn, spawnSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { parseEnv } from "node:util"
import { startLocalSupabase } from "../test/support/local-supabase"
import { PASSWORD, PEOPLE } from "./people"

/** The database in memory, then the site. E2E_APP_DIR: a folder that holds a build already. */
const dir = path.resolve(process.env.E2E_APP_DIR ?? ".")
const dist = process.env.NEXT_DIST_DIR ?? ".next-e2e"

async function main() {
  const local = await startLocalSupabase({ port: 54460 })
  const rpc = async (user: { id: string; email: string }, fn: string, args: object) => {
    const r = await fetch(`${local.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json", apikey: local.env.SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${local.token(user, "aal2")}` }, body: JSON.stringify(args) })
    if (!r.ok) throw new Error(`${fn}: ${await r.text()}`)
  }
  for (const [email, name, role] of Object.values(PEOPLE)) {
    const user = await local.createUser(email, { password: PASSWORD, name, ...(role === "user" ? {} : { role }) })
    await local.pg.query("insert into profile_details (user_id, onboarded_at) values ($1, now()) on conflict (user_id) do update set onboarded_at = now()", [user.id])
    await rpc(user, "connect_join", { p_name: name, p_kind: "author" })
    if (email === PEOPLE.ana[0]) await local.pg.query("update profile_details set birth_consent_version = '2026-12-01' where user_id = $1", [user.id])
    if (email === PEOPLE.ana[0]) await local.pg.query("insert into birth_charts (user_id, is_self, name, gender, birth_date, birth_time, place_name, latitude, longitude, timezone, ayanamsa, node_type, dasha_year, summary) values ($1, true, 'Ana Example', 'female', '1988-06-23', '06:15', 'Pune', 18.52, 73.86, 'Asia/Kolkata', 'lahiri', 'mean', 'julian', '{}')", [user.id])
    await local.pg.query("update researchers set is_public = true, audience = 'public' where user_id = $1", [user.id])
  }
  // The second step has its own tests (vitest); here it would only need a phone.
  await local.pg.exec("update research_settings set require_staff_mfa = false")
  // Ivy manages AI Blogs without any role of the site; Ada, an administrator of the site, does not.
  await local.pg.query("insert into ai_blog_admins (email) values ($1)", [PEOPLE.ivy[0]])
  const live = existsSync(path.join(dir, ".env.local")) ? parseEnv(readFileSync(path.join(dir, ".env.local"), "utf8")) : {}
  // Empty, not missing: Next.js loads .env.local for names that are not set.
  const env = { ...process.env, ...Object.fromEntries(Object.keys(live).map((k) => [k, ""])), ...local.env, NEXT_PUBLIC_SITE_URL: "http://localhost:3060", NEXT_DIST_DIR: dist, NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv
  const next = [path.join(dir, "node_modules/next/dist/bin/next")]
  if (!existsSync(path.join(dir, dist, "BUILD_ID")) && spawnSync(process.execPath, [...next, "build", "--no-lint"], { cwd: dir, env, stdio: "inherit" }).status) process.exit(1)
  const app = spawn(process.execPath, [...next, "start", "-p", "3060", "-H", "localhost"], { cwd: dir, env, stdio: "inherit" })
  const stop = () => (app.kill(), process.exit(0))
  process.on("SIGTERM", stop).on("SIGINT", stop)
  app.on("exit", (code) => process.exit(code ?? 1))
}
main().catch((e) => (console.error(String(e.message).slice(0, 400)), process.exit(1)))
