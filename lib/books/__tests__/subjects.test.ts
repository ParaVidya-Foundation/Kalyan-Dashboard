import { describe, expect, it } from "vitest"
import { isHealth } from "../subjects"
import { chunkPages, cleanPages } from "../text"
import { neurons } from "../usage"

describe("health note", () => {
  it.each(["Which planet shows disease?", "What cures fever in Ayurveda?", "How is longevity calculated?", "कौन सा ग्रह रोग देता है?"])("goes with: %s", (q) => expect(isHealth(q)).toBe(true))
  it.each(["What does Jupiter in the 10th house give?", "Which gemstone is for Saturn?", "What are special lagnas?"])("does not go with: %s", (q) => expect(isHealth(q)).toBe(false))
})

it("knows what tokens cost in neurons, and says when it does not", () => {
  expect(neurons({ provider: "cloudflare", model: "@cf/baai/bge-m3", input: 1_000_000, output: 0 })).toBe(1075)
  expect(neurons({ provider: "ollama", model: "bge-m3", input: 1_000_000, output: 0 })).toBe(0)
  expect(neurons({ provider: "cloudflare", model: "@cf/new/model", input: 1, output: 1 })).toBeNull()
})

describe("chapters and sentences", () => {
  it("starts a listed chapter at its heading, not at the top of the page", () => {
    const chunks = chunkPages(cleanPages([
      { no: 1, text: "Opening words about the lamps of the old house by the river.", heading: "Lamps" },
      { no: 2, text: "The last lamp is put out when the final guest has gone home.\n\nOf Bells and Ropes\n\nEach rope is changed in spring by the bell ringer of the town.", heading: "Of Bells and Ropes" },
    ]))
    expect(chunks.map((c) => [c.chapter, c.pageStart])).toEqual([["Lamps", 1], ["Of Bells and Ropes", 2]])
    expect(chunks[0].content).toContain("final guest")
  })
  it("cuts Hindi at the danda, never inside a sentence", () => {
    const text = Array.from({ length: 60 }, (_, i) => `यह वाक्य संख्या ${i + 100} है और इसमें पितरों के बारे में एक अलग बात लिखी गई है।`).join(" ")
    const chunks = chunkPages(cleanPages([{ no: 1, text }]))
    expect(chunks.length).toBeGreaterThan(2)
    for (const c of chunks) expect(c.content).toMatch(/^यह[\s\S]*।$/)
  })
})
