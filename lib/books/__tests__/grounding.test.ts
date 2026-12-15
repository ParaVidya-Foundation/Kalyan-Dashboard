import { describe, expect, it } from "vitest"
import { ground, pageLabel, quoteIsIn, quotePage, type Draft, type Passage } from "../grounding"

const passage = (id: number, content: string, extra: Partial<Passage> = {}): Passage => ({
  id, bookId: "b", slug: "test", title: "Test Book", author: "A", chapter: "Chapter 1", pageStart: 5, pageEnd: 5, labelStart: "3", labelEnd: "3", pages: [], content, ...extra,
})
const passages = [passage(1, "Śani in the seventh house\ndelays marriage, but does not deny it."), passage(2, "Jupiter in the fifth house blesses with children.", { labelStart: null, labelEnd: null })]
const draft = (paragraphs: Draft["paragraphs"], found = true): Draft => ({ found, paragraphs, missing: "", followUps: [] })

describe("quoteIsIn", () => {
  it("ignores case, accents, punctuation and line breaks", () => expect(quoteIsIn("shani in the Seventh house delays marriage", passages[0].content)).toBe(true))
  it("accepts an ellipsis only when every part is there", () => {
    expect(quoteIsIn("Śani in the seventh house … does not deny it", passages[0].content)).toBe(true)
    expect(quoteIsIn("Śani in the seventh house … denies marriage", passages[0].content)).toBe(false)
  })
  it("rejects changed words, cut words and quotes too short to prove anything", () => {
    expect(quoteIsIn("Śani in the eighth house delays marriage", passages[0].content)).toBe(false)
    expect(quoteIsIn("in the seventh house delays marri", passages[0].content)).toBe(false)
    expect(quoteIsIn("the seventh house", passages[0].content)).toBe(false)
  })
})

describe("ground", () => {
  it("keeps a supported paragraph and cites the right page", () => {
    const result = ground(draft([{ text: "Saturn delays marriage.", sources: [{ passage: 1, quote: "Śani in the seventh house delays marriage" }] }]), passages)!
    expect(result.text).toBe("Saturn delays marriage. [1]")
    expect(result.sources).toEqual([expect.objectContaining({ n: 1, title: "Test Book", chapter: "Chapter 1", page: "p. 3" })])
  })
  it("drops a paragraph whose quote is invented, or is credited to the wrong passage", () => {
    const result = ground(
      draft([
        { text: "Real.", sources: [{ passage: 2, quote: "Jupiter in the fifth house blesses with children" }] },
        { text: "Invented.", sources: [{ passage: 1, quote: "Saturn always brings great wealth to everyone" }] },
        { text: "Wrong passage.", sources: [{ passage: 2, quote: "Śani in the seventh house delays marriage" }] },
        { text: "No source.", sources: [] },
        { text: "No such passage.", sources: [{ passage: 9, quote: "Jupiter in the fifth house blesses with children" }] },
      ]),
      passages,
    )!
    expect(result.text).toBe("Real. [1]")
    expect(result.droppedParagraphs).toBe(4)
  })
  it("returns nothing when no paragraph survives or the model found nothing", () => {
    expect(ground(draft([{ text: "Invented.", sources: [{ passage: 1, quote: "this is not in the passage at all" }] }]), passages)).toBeNull()
    expect(ground(draft([{ text: "X", sources: [{ passage: 2, quote: "Jupiter in the fifth house blesses" }] }], false), passages)).toBeNull()
  })
})

it("traces a quote to its own page in a passage that runs over several", () => {
  const first = "The lantern is cleaned every morning by the youngest pupil."
  const long = passage(3, `${first} The copper bell is rung seven times at noon.`, { pageStart: 9, pageEnd: 10, labelStart: "7", labelEnd: "8", pages: [{ at: 0, no: 9, label: "7" }, { at: first.length + 1, no: 10, label: "8" }] })
  expect(quotePage("The copper bell is rung seven times", long)).toBe("p. 8")
  expect(quotePage("cleaned every morning by the youngest pupil", long)).toBe("p. 7")
  expect(quotePage("the youngest pupil. The copper bell", long)).toBe("p. 7–8")
  const result = ground(draft([{ text: "Both.", sources: [{ passage: 1, quote: "The lantern is cleaned every morning" }, { passage: 1, quote: "bell is rung seven times" }] }]), [long])!
  expect(result.sources.map((s) => s.page)).toEqual(["p. 7", "p. 8"])
  expect(result.text).toBe("Both. [1][2]")
})

it("says which kind of page number it gives", () => {
  expect(pageLabel({ pageStart: 5, pageEnd: 6, labelStart: "3", labelEnd: "4" })).toBe("p. 3–4")
  expect(pageLabel({ pageStart: 5, pageEnd: 5, labelStart: null, labelEnd: null })).toBe("file page 5")
  expect(pageLabel({ pageStart: null, pageEnd: null, labelStart: null, labelEnd: null })).toBeNull()
})
