/**
 * Local staging for Book AI Chat: `pnpm staging <command>`. Costs nothing and shares nothing with
 * the live site: its own database and files (.staging/), port, build folder and credentials.
 *
 *   db              start the staging database; leave it running
 *   dev             start the app on http://localhost:3003; leave it running
 *   books <...>     `pnpm books <...>` against staging (add, work, publish, search, eval, ...)
 *   scripture <...> `pnpm scripture <...>` against staging (sync, status, search, ask, eval)
 *   check           show the settings in use and call both AI models once
 *
 * Settings come from .env.staging.local only (copy .env.staging.example). Nothing is inherited
 * from .env.local, and a credential that also appears there is refused.
 */
import { spawn } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { parseEnv } from "node:util"

const PORT = 3003
const DB_PORT = 54399
const LOCAL_DB = { SUPABASE_URL: `http://127.0.0.1:${DB_PORT}`, SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_test_only", SUPABASE_SECRET_KEY: "sb_secret_local_test_only_000" }

const read = (file: string): Record<string, string | undefined> => (existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {})

export function stagingEnv(live: Record<string, string | undefined>, staging: Record<string, string | undefined>): Record<string, string> {
  for (const [name, value] of Object.entries(staging)) {
    if (!value?.trim()) continue
    const shared = Object.entries(live).find(([, v]) => v === value && /KEY|SECRET|TOKEN|SUPABASE/.test(name))
    if (shared) throw new Error(`${name} in .env.staging.local is the same as ${shared[0]} in .env.local. Staging must have its own.`)
  }
  const hosted = Object.keys(LOCAL_DB).filter((name) => staging[name]?.trim())
  if (hosted.length && hosted.length < 3) throw new Error("Set all three SUPABASE_ values in .env.staging.local, or none to use the local staging database.")
  return {
    // Empty, not missing: Next.js and the scripts load .env.local for names that are not set.
    ...Object.fromEntries(Object.keys(live).map((name) => [name, ""])),
    ...(hosted.length ? {} : LOCAL_DB),
    ...Object.fromEntries(Object.entries(staging).flatMap(([k, v]) => (v?.trim() ? [[k, v]] : []))),
    NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
    NEXT_DIST_DIR: ".next-staging",
  }
}

function run(args: string[], env: Record<string, string>, after = () => {}) {
  // Model settings in this terminal must not leak in either.
  const base = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(BOOK_|QWEN_|CLOUDFLARE_|OLLAMA_BASE|ANTHROPIC_|SUPABASE_)/.test(name)))
  const child = spawn(process.execPath, args, { stdio: "inherit", env: { ...base, ...env } as unknown as NodeJS.ProcessEnv })
  process.on("SIGINT", () => {})
  child.on("exit", (code) => {
    after()
    process.exit(code ?? 1)
  })
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (!existsSync(".env.staging.local") && command !== "db") throw new Error("Copy .env.staging.example to .env.staging.local first, and fill in the AI provider.")
  const env = stagingEnv(read(".env.local"), read(".env.staging.local"))
  const tsx = ["node_modules/tsx/dist/cli.mjs", "--conditions=react-server"]
  switch (command) {
    case "db": {
      const { startLocalSupabase } = await import("../test/support/local-supabase")
      const local = await startLocalSupabase({ port: DB_PORT, dataDir: ".staging" })
      // Made-up accounts of a database that listens on this computer only.
      for (const [email, password, role] of [["reader@kalyan.test", "Reader-pass-1"], ["editor@kalyan.test", "Editor-pass-1", "admin"]] as const) {
        if (!(await local.pg.query("select 1 from auth.users where email = $1", [email])).rows.length) await local.createUser(email, { password, role })
      }
      console.info(`Staging database: ${local.url}\nAccounts: reader@kalyan.test / Reader-pass-1, editor@kalyan.test / Editor-pass-1 (admin)\nPress Ctrl+C to stop. Data is kept in .staging/`)
      for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => void local.close().then(() => process.exit(0)))
      return
    }
    case "dev": {
      // This computer only: the test accounts are public. Next.js adds the build folder to tsconfig.json; put the file back afterwards.
      const tsconfig = readFileSync("tsconfig.json")
      return run(["node_modules/next/dist/bin/next", "dev", "-H", "localhost", "-p", String(PORT)], env, () => writeFileSync("tsconfig.json", tsconfig))
    }
    case "books":
    case "check":
      return run([...tsx, "scripts/books.ts", ...(command === "check" ? ["check"] : rest)], env)
    case "scripture":
      return run([...tsx, "scripts/scripture.ts", ...rest], env)
    default:
      throw new Error("Commands: db, dev, books <command>, scripture <command>, check")
  }
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/staging.ts")) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
