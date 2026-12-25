import { describe, expect, it } from "vitest"
import { checkDraft, joinParts, joinQuotes, longestCopy, type GivenPassage, type ScriptureDraft } from "../grounding"
import { opponents } from "../voices"

const comment = (...texts: string[]) => texts.map((content, part) => ({ part, content }))

describe("whose words a commentary holds", () => {
  it("marks an opponent's argument up to the reply, across parts", () => {
    const found = opponents("some-comment-en", "1.1.5", comment("The soul is eternal. But, an objection is raised, the soul is born with the body.", "And it dies with the body as well.--Not so, we reply. The soul is never born."))
    expect(found.get(0)!.join(" ")).toContain("born with the body")
    expect(found.get(0)!.join(" ")).not.toContain("eternal")
    expect(found.get(1)!.join(" ")).toContain("dies with the body")
    expect(found.get(1)!.join(" ")).not.toContain("never born")
  })
  it("marks a speech that began without a sign but is answered as a whole", () => {
    const found = opponents("some-comment-en", "1.1.6", comment("No outward things exist apart from ideas.", "To all this we (the Vedantins) make the following reply.--Outward things do exist."))
    expect(found.get(0)).toEqual(["No outward things exist apart from ideas."])
    expect(found.get(1)).toEqual([])
  })
  it("knows the long debates that were read by hand", () => {
    const found = opponents("brahma-sutra-ramanuja-en", "1.1.4", Array.from({ length: 50 }, (_, part) => ({ part, content: `Part number ${part} of the long comment.` })))
    expect(found.get(32)).toHaveLength(1)
    expect(found.get(47)).toEqual([])
  })
  it("leaves a comment without a debate alone", () => {
    expect(opponents("some-comment-en", "2.47", comment("Work without looking for the fruits of work.")).get(0)).toEqual([])
  })
})

describe("quotations", () => {
  const passage: GivenPassage = { id: 1, kind: "commentary", school: "advaita", verses: ["2.2.28"], content: "No outward things exist apart from our ideas of them. We reply that outward things are perceived by everybody at all times.", opponent: ["No outward things exist apart from our ideas of them."] }
  const draft = (quote: string): ScriptureDraft => ({ found: true, parts: [{ role: "school", school: "advaita", text: "The world is seen by all.", sources: [{ passage: 1, quote }] }], best: [], hindi: [], missing: "", followUps: [] })

  it("refuses an opponent's words as a teacher's view", () => {
    expect(checkDraft(draft("No outward things exist apart from our ideas"), [passage])).toBeNull()
    expect(checkDraft(draft("outward things are perceived by everybody"), [passage])?.parts).toHaveLength(1)
  })
  it("prints the library's words when a quotation has a slip, and nothing when too little is right", () => {
    expect(longestCopy("that outward things are perceived by everybody at any time", passage.content)).toBe("that outward things are perceived by everybody at")
    expect(longestCopy("outward things are only a dream of the sleeping god", passage.content)).toBeNull()
  })
  it("joins quotations of one passage in its own order", () => {
    expect(joinQuotes("One two three four five six.", ["five six", "One two", "two three"])).toBe("One two three … five six")
  })
  it("puts the plain answer before the schools and joins paragraphs of one kind", () => {
    const part = (role: "explanation" | "school", text: string) => ({ role, school: role === "school" ? ("advaita" as const) : null, text, quotes: [] })
    expect(joinParts([part("school", "S"), part("explanation", "A"), part("explanation", "B")]).map((p) => p.text)).toEqual(["A\n\nB", "S"])
  })
})
