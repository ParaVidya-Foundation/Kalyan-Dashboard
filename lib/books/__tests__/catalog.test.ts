import { readdirSync } from "node:fs"
import { expect, it } from "vitest"
import { BOOKS } from "../catalog"

it("every listed book has its own number and name, and a cover that exists", () => {
  expect(new Set(BOOKS.map((b) => b.id)).size).toBe(BOOKS.length)
  expect(new Set(BOOKS.map((b) => b.slug)).size).toBe(BOOKS.length)
  // Exact names: Windows accepts other capitals, the live server does not.
  const covers = new Set(readdirSync("public/books").map((f) => `/books/${f}`))
  expect(BOOKS.filter((b) => !covers.has(b.image)).map((b) => b.image)).toEqual([])
})

it("has every book under a tag", () => {
  expect(BOOKS.filter((b) => !b.shelves.length).map((b) => b.slug)).toEqual([])
})
