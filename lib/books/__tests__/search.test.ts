import { expect, it } from "vitest"
import { BOOKS } from "../catalog"
import { matches } from "../search"

const find = (q: string) => BOOKS.filter((b) => matches(q, b.title, b.author, b.description, b.category, ...b.shelves, ...b.tags!)).map((b) => b.slug)

it("finds books by words in any order, other spellings and small mistakes", () => {
  expect(find("")).toHaveLength(BOOKS.length)
  expect(find("charak elements")).toEqual(["elements-of-vedic-astrology"])
  expect(find("vaastu").sort()).toEqual(find("vastu").sort())
  expect(find("siva sutra")).toEqual(find("Shiva Sutras"))
  expect(find("numerlogy")).toEqual(find("numerology"))
  expect(find("books on numerology")).toEqual(find("numerology"))
  expect(find("पितृ")).toEqual(["pitra"])
  expect(find("quantum physics")).toEqual([])
  expect(matches("geeta", "Bhagavad Gita")).toBe(true)
})
