import type { Person } from "@/lib/connect/types"
import type { Facets, Paper, PaperCard, Policies, PublicAuthor, ResearchType } from "./types"

/**
 * Placeholder papers and authors, shown only while the research library can't be reached: its migrations
 * aren't applied yet, or the database is down (tryUser in lib/server/research/db.ts). These people don't
 * exist and the papers report no findings, so every page marks them as examples and keeps them out of
 * search engines.
 */
const PREFIX = "sample-"
export const isSample = (slug: string) => slug.startsWith(PREFIX)

const AT = "2026-12-18T00:00:00.000Z"
const PEOPLE = [
  { slug: "sample-asha", name: "Asha Sample", kind: "researcher", systems: ["parashari"], expertise: ["Jupiter", "Psychology"] },
  { slug: "sample-rohan", name: "Rohan Sample", kind: "teacher", systems: ["parashari", "jaimini"], expertise: ["Nakshatras", "Moon"] },
  { slug: "sample-meera", name: "Meera Sample", kind: "author", systems: ["parashari"], expertise: ["Pitra Dosh", "Classical texts"] },
] as const

const SUBJECTS = [
  { slug: "planets", name: "Planets", description: null },
  { slug: "nakshatras", name: "Nakshatras", description: null },
  { slug: "doshas", name: "Doshas", description: null },
]

type Sample = { slug: string; title: string; by: number[]; type: ResearchType; category: string; keywords: string[]; abstract: string; sections: [string, string][] }
const PAPERS: Sample[] = [
  {
    slug: "sample-planetary-influences-on-human-psychology", title: "Planetary Influences on Human Psychology", by: [0], type: "theoretical", category: "planets",
    keywords: ["Jupiter", "Sun", "Mercury", "psychology"],
    abstract: "Example paper. It shows how a study of planetary placements and emotional tendencies could be laid out, from the classical descriptions of the planets to questions that modern psychology can test.",
    sections: [
      ["Introduction", "Classical texts connect each planet with a temperament: the Sun with confidence, Mercury with reasoning, Jupiter with judgement. This example outlines how those descriptions could be turned into clear questions."],
      ["Proposed method", "Collect birth details with a recorded time, calculate every chart with one ayanamsha, and compare the placements with answers to an established personality questionnaire."],
      ["Results", "None. This is placeholder text, and no study was carried out."],
    ],
  },
  {
    slug: "sample-comparative-study-of-nakshatras", title: "Comparative Study of Nakshatras in Astrology", by: [1, 0], type: "comparative", category: "nakshatras",
    keywords: ["Moon", "Ketu", "Venus", "nakshatra"],
    abstract: "Example paper. It shows how descriptions of the 27 nakshatras from several sources could be set side by side, starting from the nakshatra that the Moon occupies at birth.",
    sections: [
      ["Introduction", "The nakshatras divide the zodiac into 27 equal parts of 13°20′. Each has a ruling planet, and the one holding the Moon at birth begins the Vimshottari dasha."],
      ["Proposed method", "List what each source says about a nakshatra, mark where the sources agree, and keep later additions apart from the older text."],
      ["Results", "None. This is placeholder text, and no comparison was carried out."],
    ],
  },
  {
    slug: "sample-understanding-pitra-dosh", title: "Understanding Pitra Dosh and Its Remedies", by: [2], type: "textual", category: "doshas",
    keywords: ["Pitra Dosh", "Saturn", "Rahu", "Sun"],
    abstract: "Example paper. It shows how a textual study of Pitra Dosh could be organised: the combinations that are named, the sources that name them, and the remedies that tradition connects with them.",
    sections: [
      ["Introduction", "Pitra Dosh is a traditional name for chart combinations linked with the ancestors, often involving the Sun, the ninth house, Rahu or Saturn. Definitions differ from one author to another."],
      ["Proposed method", "Gather the definitions, note the edition and verse of each, and compare them before discussing any remedy."],
      ["Results", "None. This is placeholder text, not advice, and no sources were compared."],
    ],
  },
]

const author = (i: number): PublicAuthor => ({ name: PEOPLE[i].name, affiliation: null, orcid: null, corresponding: false, profile: PEOPLE[i].slug, verified: false })
const card = (p: Sample): PaperCard => ({
  id: p.slug, slug: p.slug, title: p.title, abstract: p.abstract, authors: p.by.map(author), type: p.type, categories: [p.category], tags: [], language: "en", licence: "cc-by-4.0",
  publishedAt: AT, peerReviewed: false, retracted: false, reads: 0, version: 1, pages: 1,
})
export const sampleText = (slug: string) => PAPERS.find((p) => p.slug === slug)?.sections ?? []

function search(p: Record<string, unknown>) {
  const words = String(p.q ?? "").toLowerCase().split(/\s+/).filter(Boolean)
  const found = PAPERS.filter((x) => {
    const text = [x.title, x.abstract, ...x.keywords, ...x.by.map((i) => PEOPLE[i].name)].join(" ").toLowerCase()
    return words.every((w) => text.includes(w)) && (!p.category || p.category === x.category) && (!p.type || p.type === x.type) && (!p.year || p.year === AT.slice(0, 4)) && (!p.licence || p.licence === "cc-by-4.0") && !p.tag && !p.reviewed
  })
  return { total: found.length, items: Number(p.page ?? 1) > 1 ? [] : found.map(card) }
}

function paper(slug: unknown): Paper | null {
  const p = PAPERS.find((x) => x.slug === slug)
  return p ? {
    ...card(p), archived: false, keywords: p.keywords, methodology: {}, references: [], funding: null, competingInterests: null, aiUsed: false, aiStatement: null, updatedAt: AT, retractedAt: null,
    reviewCount: 0, downloadable: false, versions: [{ no: 1, publishedAt: AT, note: null, pages: 1, peerReviewed: false }], corrections: [], supplements: [],
    related: PAPERS.filter((x) => x !== p).map(card), bookmarked: false, lastPage: null,
  } : null
}

function person(slug: unknown): Person | null {
  const i = PEOPLE.findIndex((x) => x.slug === slug)
  if (i < 0) return null
  const p = PEOPLE[i]
  const publications = PAPERS.filter((x) => x.by.includes(i)).map(card)
  return {
    id: p.slug, slug: p.slug, name: p.name, kind: p.kind, headline: "Example profile", affiliation: null, city: null, country: null, systems: [...p.systems], expertise: [...p.expertise], photo: null,
    marks: { email: false, identity: false, affiliation: false, qualification: false }, papers: publications.length, own: false, audience: null, restricted: false, indexed: false, joinedAt: AT, cover: null,
    biography: "This person doesn't exist. The profile shows how an author's page looks.", interests: [], education: [], experience: [], affiliations: [], languages: ["en"], links: [], orcid: null,
    credentials: [], skills: [], birth: null, allowFollow: false, following: false, blocked: false, allowConnect: false, relation: "none", followers: null, connections: null, reads: null, mutual: [],
    publications, posts: [], coauthors: [], projects: [], achievements: [],
  }
}

const facets = (): Facets => ({ categories: SUBJECTS.map((s) => ({ ...s, count: PAPERS.filter((p) => p.category === s.slug).length })), tags: [], total: PAPERS.length })
const policies = (): Policies => ({
  minReviewers: 2, submissionsOpen: false, maxFileMb: 20, maxPages: 100,
  policies: [{
    slug: "peer-review", title: "How papers are reviewed", updatedAt: AT,
    body: "An editor checks every paper before it is published. Independent reviewers may then report on it, and only a paper with enough of their reports is marked as peer reviewed.\n\nThe full policies appear here when the library opens.",
  }],
})

/** What a database function would have answered, or null where there is no example. */
export function sampleAnswer(fn: string, args: object): unknown {
  const a = args as { p?: Record<string, unknown>; p_slug?: string }
  switch (fn) {
    case "research_facets": return facets()
    case "research_search": return search(a.p ?? {})
    case "research_paper": return paper(a.p_slug)
    case "connect_person": return person(a.p_slug)
    case "research_policy_list": return policies()
    default: return null
  }
}
