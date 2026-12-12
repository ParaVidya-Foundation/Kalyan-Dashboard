import path from "node:path"
// @ts-expect-error -- eslint 8 ships no type declarations; only lintText is used below.
import { ESLint } from "eslint"
import { describe, expect, it } from "vitest"

/**
 * The ESLint fence in .eslintrc.json keeps the privileged Supabase client and server-only
 * modules out of code that ships to the browser. These cases lint snippets as if they lived
 * at the given paths (the files need not exist).
 */
type LintResult = { messages: { ruleId: string | null }[] }
const eslint: { lintText(code: string, options: { filePath: string }): Promise<LintResult[]> } = new ESLint({
  cwd: path.resolve(__dirname, "../../.."),
})

async function restricted(filePath: string, code: string): Promise<boolean> {
  const [result] = await eslint.lintText(code, { filePath })
  return result.messages.some((m) => m.ruleId === "@typescript-eslint/no-restricted-imports")
}

const ADMIN = `import { createSupabaseAdminClient } from "@/lib/server/admin"\nexport const c = createSupabaseAdminClient\n`
const ADMIN_RELATIVE = `import { createSupabaseAdminClient } from "../../lib/server/admin"\nexport const c = createSupabaseAdminClient\n`
const SERVER = `import { createSupabaseServerClient } from "@/lib/server/supabase"\nexport const c = createSupabaseServerClient\n`
const SERVER_TYPE = `import type { SupabaseEnv } from "@/lib/server/env"\nexport type E = SupabaseEnv\n`
const CALC = `import { computeBirthChart } from "@/lib/astro/chart"\nexport const c = computeBirthChart\n`

describe("ESLint import fence", { timeout: 60_000 }, () => {
  it("blocks the admin client in client code, pages and ordinary API routes", async () => {
    expect(await restricted("components/users/x.tsx", ADMIN)).toBe(true)
    expect(await restricted("app/account/page.tsx", ADMIN)).toBe(true)
    expect(await restricted("app/api/kundli/generate/route.ts", ADMIN)).toBe(true)
    expect(await restricted("lib/services/x.ts", ADMIN)).toBe(true)
    expect(await restricted("components/a/b.tsx", ADMIN_RELATIVE)).toBe(true)
  })

  it("allows the admin client only in its fenced areas", async () => {
    expect(await restricted("lib/server/accounts.ts", ADMIN)).toBe(false)
    expect(await restricted("app/admin/users/page.tsx", ADMIN)).toBe(false)
    expect(await restricted("app/api/admin/users/route.ts", ADMIN)).toBe(false)
    expect(await restricted("scripts/bootstrap-admin.ts", ADMIN)).toBe(false)
  })

  it("keeps server-only modules out of components, hooks and client services", async () => {
    expect(await restricted("components/layout/header.tsx", SERVER)).toBe(true)
    expect(await restricted("hooks/use-x.ts", SERVER)).toBe(true)
    expect(await restricted("lib/store.ts", SERVER)).toBe(true)
    expect(await restricted("components/layout/header.tsx", SERVER_TYPE)).toBe(false)
  })

  it("lets Server Components and route handlers use the user-scoped client", async () => {
    expect(await restricted("app/account/page.tsx", SERVER)).toBe(false)
    expect(await restricted("app/api/account/route.ts", SERVER)).toBe(false)
  })

  it("still enforces the existing calculation-module boundary", async () => {
    expect(await restricted("components/astro/x.tsx", CALC)).toBe(true)
    expect(await restricted("app/admin/stats/page.tsx", CALC)).toBe(true)
  })
})
