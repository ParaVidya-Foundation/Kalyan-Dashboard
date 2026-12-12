import path from "node:path"
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
      // `server-only` throws when imported outside a React Server Components build.
      "server-only": path.resolve(__dirname, "test/stubs/server-only.ts"),
    },
  },
  test: {
    exclude: ["**/node_modules/**", "**/.next/**", "**/.next-*/**", "VedAstro-master/**", "**/*.db.test.ts"],
  },
})
