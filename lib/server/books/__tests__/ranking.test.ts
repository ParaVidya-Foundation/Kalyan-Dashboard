import { expect, it } from "vitest"
import { fuse } from "../knowledge"
import { answerLanguage } from "../llm"

it("mixes both orders, and loses nothing the reranker left out", () => {
  expect(fuse(["a", "b", "c", "d"], [0, 1, 2, 3])).toEqual(["a", "b", "c", "d"])
  expect(fuse(["a", "b", "c"], [2, 1, 0])[0]).toBe("a")
  // The search's first result stays near the top although the reranker puts it last.
  const hits = Array.from({ length: 30 }, (_, i) => i)
  expect(fuse(hits, [...hits.slice(1), 0]).indexOf(0)).toBeLessThan(10)
  expect(fuse(["a", "b", "c"], [1, 1]).toSorted()).toEqual(["a", "b", "c"])
})

it("asks for the reader's language", () => {
  expect(answerLanguage("मन को कैसे वश में करें?")).toContain("Hindi")
  expect(answerLanguage("মন কীভাবে শান্ত হয়?")).toContain("Not English")
  expect(answerLanguage("What is karmaṇya — “duty”?")).not.toContain("Not English")
})
