import { readdirSync } from "node:fs"
import { expect, it } from "vitest"
import { SCRIPTURES } from "@/lib/server/scripture/catalog"

it("has one cover for every scripture", () => {
  expect(readdirSync("public/books/scripture-books").sort()).toEqual(SCRIPTURES.map((s) => `${s.slug}.webp`).sort())
})
