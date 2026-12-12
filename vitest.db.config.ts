import { defineConfig } from "vitest/config"
import base from "./vitest.config"

// Integration tests against a real Supabase project (`pnpm test:db`).
// They read .env.local, create throwaway users with the secret key, and delete them afterwards.
// Kept out of the default `pnpm test` run so that stays offline and needs no credentials.
// Not built with mergeConfig: it would append to the base `exclude`, which filters these files out.
export default defineConfig({
  resolve: base.resolve,
  test: {
    include: ["**/*.db.test.ts"],
    exclude: ["**/node_modules/**", "**/.next/**", "**/.next-*/**", "VedAstro-master/**"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
})
