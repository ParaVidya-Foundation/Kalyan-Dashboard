import { describe, expect, it } from "vitest"
import { schoolsIn } from "../catalog"
import { checkDraft, locate, type GivenPassage, type ScriptureDraft } from "../grounding"
import { refsIn, versesOf, worksIn } from "../refs"
import { shingles, soundsOf, splitText, toIast } from "../sanskrit"

const VERSE = "कर्मण्येवाधिकारस्ते मा फलेषु कदाचन।\nमा कर्मफलहेतुर्भूर्मा ते सङ्गोऽस्त्वकर्मणि॥"

describe("Sanskrit", () => {
  it("writes Devanagari in roman letters by fixed rules", () => expect(toIast("कर्मण्येवाधिकारस्ते मा फलेषु कदाचन")).toBe("karmaṇyevādhikāraste mā phaleṣu kadācana"))
  it("hears the same verse in every common spelling", () => {
    const sounds = soundsOf(VERSE)
    for (const typed of ["karmanye vadhikaraste ma phaleshu kadachana", "karmaṇy evādhikāras te mā phaleṣu kadācana"]) expect(shingles(typed).every((s) => sounds.includes(s))).toBe(true)
    expect(shingles("yada yada hi dharmasya").some((s) => sounds.includes(s))).toBe(false)
  })
  it("cuts long text without losing a word", () => {
    const text = Array.from({ length: 90 }, (_, i) => `Sentence number ${i} is here.`).join(" ")
    const parts = splitText(text, 300)
    expect(parts.every((p) => p.length <= 300)).toBe(true)
    expect(parts.join(" ")).toBe(text)
  })
})

describe("verse numbers and names", () => {
  it.each([
    ["Gita 2.47", ["2.47"]], ["BG 4:7-8", ["4.7", "4.8"]], ["chapter 18 verse 66", ["18.66"]], ["गीता अध्याय २ श्लोक ४७", ["2.47"]], ["गीता २.४७", ["2.47"]], ["What is dharma?", []],
  ])("%s", (question, verses) => expect(refsIn(question).flatMap(versesOf)).toEqual(verses))
  it("knows the works people name", () => {
    expect(worksIn("What does the Garuda Purana say?")).toEqual(["garuda-purana"])
    expect(worksIn("केनोपनिषद में क्या है?")).toEqual(["kena-upanishad"])
    expect(worksIn("ईशोपनिषद और गीता")).toEqual(["bhagavad-gita", "isha-upanishad"])
    expect(worksIn("How do I vegetate less?")).toEqual([])
  })
  it("tells the schools apart", () => {
    expect(schoolsIn("Shankaracharya and Rāmānuja")).toEqual(["advaita", "vishishtadvaita"])
    expect(schoolsIn("Vishishtadvaita")).toEqual(["vishishtadvaita"])
    expect(schoolsIn("Shuddhadvaita")).toEqual(["shuddhadvaita"])
    expect(schoolsIn("Dvaita")).toEqual(["dvaita"])
    expect(schoolsIn("Advaita")).toEqual(["advaita"])
    expect(schoolsIn("विशिष्टाद्वैत")).toEqual(["vishishtadvaita"])
    expect(schoolsIn("अद्वैत")).toEqual(["advaita"])
    expect(schoolsIn("द्वैत")).toEqual(["dvaita"])
  })
})

const passages: GivenPassage[] = [
  { id: 1, kind: "translation", school: null, verses: ["2.47"], content: "Thy right is to work only; but never to the fruits thereof." },
  { id: 2, kind: "commentary", school: "advaita", verses: ["2.47"], content: "Thou art qualified for works alone, not for the path of knowledge." },
  { id: 3, kind: "commentary", school: "vishishtadvaita", verses: ["2.47"], content: "नित्ये नैमित्तिके काम्ये च केनचित् फलविशेषेण संबन्धितया श्रूयमाणे कर्मणि।" },
]
const draft = (part: Partial<ScriptureDraft["parts"][number]>, more: Partial<ScriptureDraft> = {}): ScriptureDraft => ({
  found: true, hindi: [], missing: "", followUps: [], ...more,
  parts: [{ role: "explanation", school: "", text: "One should act without a claim to the results.", sources: [{ passage: 1, quote: "Thy right is to work only" }], ...part }],
})

describe("what the reader may see of a model's answer", () => {
  it("prints a quotation as it stands in the source", () => {
    expect(locate("THY RIGHT is to work, only", passages[0].content)).toBe("Thy right is to work only")
    expect(checkDraft(draft({}), passages)!.parts[0].quotes).toEqual([{ passage: 0, text: "Thy right is to work only" }])
  })
  it.each<[string, Partial<ScriptureDraft["parts"][number]>]>([
    ["an invented quotation", { sources: [{ passage: 1, quote: "Thy right is to rest only" }] }],
    ["a quotation from a passage that was not given", { sources: [{ passage: 9, quote: "Thy right is to work only" }] }],
    ["no source at all", { sources: [] }],
    ["a verse number that was not given", { text: "As 3.19 also says, act without attachment." }],
    ["a school's view that quotes another school", { role: "school", school: "vishishtadvaita", sources: [{ passage: 2, quote: "Thou art qualified for works alone" }] }],
    ["a school's view that quotes only the translation", { role: "school", school: "advaita" }],
    ["a teacher named without his own words", { text: "Madhva teaches that one should act." }],
    ["a comparison that quotes one side", { role: "comparison", sources: [{ passage: 2, quote: "Thou art qualified for works alone" }] }],
    ["a Sanskrit line that is not in the texts", { text: "यह कहता है: कर्मण्यकर्म यः पश्येत्सर्वदा सुखी भवेत्॥" }],
  ])("removes %s", (_, part) => expect(checkDraft(draft(part), passages)).toBeNull())
  it("keeps a school's view that quotes that school, in Sanskrit too", () => {
    const parts = checkDraft(draft({ role: "school", school: "vishishtadvaita", text: "Ramanuja speaks of daily and occasional works.", sources: [{ passage: 3, quote: "नित्ये नैमित्तिके काम्ये" }] }), passages)!.parts
    expect(parts[0]).toMatchObject({ school: "vishishtadvaita", quotes: [{ passage: 2, text: "नित्ये नैमित्तिके काम्ये" }] })
  })
  it("takes quotation marks off words that nobody said", () => expect(checkDraft(draft({ text: 'It says "always work without any pause" and more.' }), passages)!.parts[0].text).toBe("It says always work without any pause and more."))
  it("allows a Hindi rendering of a translation only, never a new verse", () => {
    const hindi = (passage: number, text: string) => checkDraft(draft({}, { hindi: [{ passage, text }] }), passages)!.hindi
    expect(hindi(1, "तुम्हारा अधिकार केवल कर्म में है।")).toHaveLength(1)
    expect(hindi(2, "तुम्हारा अधिकार केवल कर्म में है।")).toHaveLength(0)
    expect(hindi(1, "कर्मण्येवाधिकारस्ते॥")).toHaveLength(0)
  })
  it("shows nothing when the model found nothing", () => expect(checkDraft(draft({}, { found: false }), passages)).toBeNull())
})
