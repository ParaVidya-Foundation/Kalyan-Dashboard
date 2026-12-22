import { z } from "zod"

/** Shared by the server and the browser. The database checks all of this again (supabase/migrations/20261218*). */

/** Pages anyone may read. Only for wording: the limit itself is enforced by `research_page` in the database. */
export const FREE_PAGES = 2

export const RESEARCH_TYPES = {
  empirical: "Empirical study",
  textual: "Textual study",
  "case-study": "Case study",
  comparative: "Comparative study",
  theoretical: "Theoretical paper",
  methodology: "Methodology",
  review: "Literature review",
  translation: "Translation with commentary",
} as const
export type ResearchType = keyof typeof RESEARCH_TYPES

export const LICENCES = {
  "cc-by-4.0": { name: "CC BY 4.0", text: "Anyone may share and adapt it, with credit.", url: "https://creativecommons.org/licenses/by/4.0/" },
  "cc-by-sa-4.0": { name: "CC BY-SA 4.0", text: "Sharing and adapting with credit, under the same licence.", url: "https://creativecommons.org/licenses/by-sa/4.0/" },
  "cc-by-nc-4.0": { name: "CC BY-NC 4.0", text: "Sharing and adapting with credit, not for profit.", url: "https://creativecommons.org/licenses/by-nc/4.0/" },
  "cc-by-nc-nd-4.0": { name: "CC BY-NC-ND 4.0", text: "Sharing unchanged with credit, not for profit.", url: "https://creativecommons.org/licenses/by-nc-nd/4.0/" },
  "cc0-1.0": { name: "CC0 1.0", text: "No rights reserved.", url: "https://creativecommons.org/publicdomain/zero/1.0/" },
  "all-rights-reserved": { name: "All rights reserved", text: "To be read here only. No copying or downloading.", url: null },
} as const
export type Licence = keyof typeof LICENCES

export const STATUS = {
  draft: "Draft",
  submitted: "Submitted",
  screening: "Screening",
  review: "In review",
  revision: "Changes requested",
  approved: "Approved",
  published: "Published",
  rejected: "Not accepted",
  withdrawn: "Withdrawn",
  archived: "Archived",
} as const
export type PaperStatus = keyof typeof STATUS

export const METHOD_FIELDS = {
  ayanamsha: { label: "Ayanamsha", hint: "Lahiri, Raman, KP…" },
  houseSystem: { label: "House system", hint: "Whole sign, Sripati, Placidus…" },
  ephemeris: { label: "Ephemeris", hint: "Name and version" },
  software: { label: "Calculation software and version", hint: "Name and exact version" },
  dataset: { label: "Datasets", hint: "Source, size, how birth times were checked" },
  statistics: { label: "Statistical methods", hint: "Tests, corrections, significance level" },
  sampling: { label: "Sample and selection", hint: "How cases and controls were chosen" },
  limitations: { label: "Limitations", hint: "What this study can't show" },
} as const
export type MethodField = keyof typeof METHOD_FIELDS

export const REPORT_REASONS = {
  copyright: "Copyright",
  plagiarism: "Plagiarism",
  "false-data": "False or invented data",
  abuse: "Abusive content",
  privacy: "Personal information",
  impersonation: "Impersonation",
  harassment: "Harassment",
  spam: "Spam",
  "false-credentials": "False qualifications",
  other: "Something else",
} as const

export const NOTICES = { correction: "Correction", addendum: "Addendum", "expression-of-concern": "Expression of concern", retraction: "Retraction" } as const
export const RECOMMENDATIONS = { accept: "Accept", minor: "Minor changes", major: "Major changes", reject: "Reject" } as const
export const MISSING: Record<string, string> = {
  title: "a title of at least 8 characters",
  abstract: "an abstract of at least 100 characters",
  keywords: "at least three keywords",
  type: "the kind of research",
  categories: "a category",
  licence: "a licence",
  ai: "the statement about AI tools",
  declarations: "the declarations",
  authors: "the authors",
  pdf: "the PDF",
}

// ---------------------------------------------------------------- input
const text = (max: number) => z.string().trim().max(max)
const optional = (max: number) => text(max).nullish().transform((v) => v || null)
const enumOf = <T extends object>(o: T) => z.enum(Object.keys(o) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]])
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60)
/** http(s) only: these become links. */
export const webUrl = z.string().trim().max(500).refine((v) => URL.canParse(v) && /^https?:$/.test(new URL(v).protocol), "Please enter a full web address, starting with https://")

/** ORCID iDs end in a check digit (ISO 7064 mod 11-2). */
export function isOrcid(value: string): boolean {
  if (!/^\d{4}-\d{4}-\d{4}-\d{3}[0-9X]$/.test(value)) return false
  const digits = value.replaceAll("-", "")
  let total = 0
  for (const d of digits.slice(0, 15)) total = (total + Number(d)) * 2
  const check = (12 - (total % 11)) % 11
  return digits[15] === (check === 10 ? "X" : String(check))
}
const orcid = optional(60)
  .transform((v) => v?.replace(/^https?:\/\/orcid\.org\//, "") ?? null)
  .refine((v) => v === null || isOrcid(v), "That isn't a valid ORCID iD.")

export const referenceSchema = z.object({
  text: text(1000).min(5, "A reference needs some text."),
  doi: optional(200).transform((v) => v?.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "") ?? null).refine((v) => v === null || /^10\.\d{4,9}\/\S+$/.test(v), "A DOI looks like 10.1234/abcd."),
  url: z.union([z.literal(""), webUrl]).nullish().transform((v) => v || null),
})
export const authorSchema = z.object({
  id: z.uuid().nullish(),
  me: z.boolean().default(false),
  name: text(120).min(2, "Please enter each author's name."),
  email: z.union([z.literal(""), z.email("Please check the authors' e-mail addresses.").max(254)]).nullish().transform((v) => v?.toLowerCase() || null),
  affiliation: optional(300),
  orcid,
  corresponding: z.boolean().default(false),
})
export const draftSchema = z.object({
  title: text(300).min(1, "Please enter a title."),
  abstract: text(5000),
  keywords: z.array(text(60)).max(12),
  type: enumOf(RESEARCH_TYPES).nullable(),
  categories: z.array(slug).max(4),
  tags: z.array(slug).max(10),
  language: z.string().regex(/^[a-z]{2,3}$/),
  licence: enumOf(LICENCES).nullable(),
  methodology: z.partialRecord(enumOf(METHOD_FIELDS), text(1500)),
  references: z.array(referenceSchema).max(300),
  funding: optional(1000),
  competingInterests: optional(1000),
  aiUsed: z.boolean().nullable(),
  aiStatement: optional(2000),
  authors: z.array(authorSchema).min(1).max(20),
  note: optional(500),
})
export type Draft = z.input<typeof draftSchema>
export const declarationSchema = z.object({ original: z.literal(true), rights: z.literal(true), ethics: z.literal(true), holder: text(200).min(2) })

export const profileSchema = z.object({
  name: text(100).min(2, "Please enter your name."),
  headline: optional(160),
  biography: optional(4000),
  expertise: z.array(text(60)).max(12),
  interests: z.array(text(60)).max(12),
  affiliation: optional(200),
  country: optional(80),
  orcid,
  links: z.array(z.object({ label: text(40).min(1), url: webUrl })).max(6),
  isPublic: z.boolean(),
  showMetrics: z.boolean(),
  allowFollow: z.boolean(),
})
export const reportSchema = z.object({
  targetType: z.enum(["paper", "researcher", "post", "project"]),
  targetId: z.uuid(),
  reason: enumOf(REPORT_REASONS),
  details: text(5000).min(20, "Please describe the problem in at least 20 characters."),
  contactName: optional(120),
  contactEmail: z.union([z.literal(""), z.email("Please check your e-mail address.").max(254)]).nullish().transform((v) => v || null),
})

const uuid = z.uuid()
const message = optional(5000)
export const DECISIONS = ["screen", "review", "revise", "reject", "reopen", "approve", "publish", "publish_direct", "publish_version", "archive", "restore", "note"] as const
export const STAFF_ROLES = ["author", "reviewer", "moderator", "editor", "admin"] as const

/** Every change the pages can ask for: the database function, and the only arguments it is given. */
export const CHANGES = {
  join: { fn: "research_join", input: z.object({ p_name: text(100).min(2, "Please enter your name."), accept: z.literal(true) }).transform(({ p_name }) => ({ p_name })) },
  profile: { fn: "research_profile_save", input: z.object({ p: profileSchema }) },
  draft: { fn: "research_draft_save", input: z.object({ p_id: uuid.nullable(), p: draftSchema }) },
  declare: { fn: "research_declare", input: z.object({ p_id: uuid, p: declarationSchema }) },
  upload: { fn: "research_version_start", input: z.object({ p_paper: uuid, p_note: optional(1000) }) },
  submit: { fn: "research_submit", input: z.object({ p_id: uuid, p_message: message }) },
  withdraw: { fn: "research_withdraw", input: z.object({ p_id: uuid, p_message: message }) },
  consent: { fn: "research_consent", input: z.object({ p_author: uuid, p_agree: z.boolean(), p_note: optional(500) }) },
  bookmark: { fn: "research_bookmark", input: z.object({ p_paper: uuid, p_on: z.boolean() }) },
  progress: { fn: "research_progress", input: z.object({ p_paper: uuid, p_page: z.number().int().min(1).max(9999) }) },
  clearHistory: { fn: "research_history_clear", input: z.object({ p_paper: uuid.nullable() }) },
  notifications: { fn: "research_notification_list", input: z.object({ p_mark: z.boolean() }) },
  follow: { fn: "research_follow", input: z.object({ p_researcher: uuid, p_on: z.boolean() }) },
  block: { fn: "research_block", input: z.object({ p_researcher: uuid, p_on: z.boolean() }) },
  post: { fn: "research_post_save", input: z.object({ p_id: uuid.nullable(), p: z.object({ title: text(200), summary: text(400), body: text(20000) }), p_submit: z.boolean() }) },
  answerReview: { fn: "research_review_answer", input: z.object({ p_id: uuid, p_accept: z.boolean(), p_no_conflict: z.boolean() }) },
  sendReview: {
    fn: "research_review_send",
    input: z.object({ p_id: uuid, p: z.object({ recommendation: enumOf(RECOMMENDATIONS), commentsAuthor: text(20000), commentsEditor: optional(10000) }) }),
  },
  decide: { fn: "research_decide", input: z.object({ p_id: uuid, p_action: z.enum(DECISIONS), p_message: message, p_internal: message }) },
  assign: { fn: "research_assign", input: z.object({ p_paper: uuid, p_reviewer: uuid, p_due: z.iso.date().nullable() }) },
  unassign: { fn: "research_unassign", input: z.object({ p_review: uuid }) },
  recordConsent: { fn: "research_consent_record", input: z.object({ p_author: uuid, p_note: text(500) }) },
  notice: { fn: "research_correct", input: z.object({ p_paper: uuid, p_kind: enumOf(NOTICES), p_body: text(4000).min(10, "Please write at least 10 characters.") }) },
  decidePost: { fn: "research_post_decide", input: z.object({ p_id: uuid, p_action: z.enum(["publish", "reject", "archive"]), p_note: optional(1000) }) },
  person: { fn: "research_person_set", input: z.object({ p_user: uuid, p_what: z.enum(["identity", "affiliation", "restrict"]), p_on: z.boolean() }) },
  role: { fn: "research_role_set", input: z.object({ p_user: uuid, p_role: z.enum(STAFF_ROLES), p_on: z.boolean() }) },
  handleReport: { fn: "research_report_set", input: z.object({ p_id: uuid, p_status: z.enum(["open", "investigating", "resolved", "dismissed"]), p_resolution: optional(2000) }) },
  settings: {
    fn: "research_settings_save",
    input: z.object({
      p: z.object({
        submissionsOpen: z.boolean(), requireStaffMfa: z.boolean(), requireScan: z.boolean(),
        minReviewers: z.number().int().min(2).max(6), maxFileMb: z.number().int().min(1).max(50), maxPages: z.number().int().min(1).max(400),
      }),
    }),
  },
  policy: { fn: "research_policy_save", input: z.object({ p: z.object({ slug: z.string().max(40), title: text(120).min(3), body: text(20000).min(20) }) }) },
  term: {
    fn: "research_term_save",
    input: z.object({
      p_kind: z.enum(["category", "tag"]),
      p: z.object({ slug, name: text(60).min(2), description: optional(400), position: z.number().int().min(0).max(9999).optional(), active: z.boolean() }),
    }),
  },
} as const
export type ChangeName = keyof typeof CHANGES
export type ChangeInput<N extends ChangeName> = z.input<(typeof CHANGES)[N]["input"]>
export type ChangeResult = { ok: true; data: unknown } | { ok: false; message: string; needs?: "sign-in" | "two-step" }

// ---------------------------------------------------------------- output of the database functions
export type PublicAuthor = { name: string; affiliation: string | null; orcid: string | null; corresponding: boolean; profile: string | null; verified: boolean }
export type PaperCard = {
  id: string; slug: string; title: string; abstract: string; authors: PublicAuthor[]; type: ResearchType; categories: string[]; tags: string[]; language: string; licence: Licence
  publishedAt: string; peerReviewed: boolean; retracted: boolean; reads: number; version: number; pages: number
}
export type Reference = { text: string; doi: string | null; url: string | null }
export type Supplement = { id: string; title: string; filename: string; bytes: number }
export type Notice = { kind: keyof typeof NOTICES; body: string; createdAt: string }
export type Paper = PaperCard & {
  archived: false; keywords: string[]; methodology: Partial<Record<MethodField, string>>; references: Reference[]; funding: string | null; competingInterests: string | null
  aiUsed: boolean; aiStatement: string | null; updatedAt: string; retractedAt: string | null; reviewCount: number; downloadable: boolean
  versions: { no: number; publishedAt: string; note: string | null; pages: number; peerReviewed: boolean }[]
  corrections: Notice[]; supplements: Supplement[]; related: PaperCard[]; bookmarked: boolean; lastPage: number | null
}
export type ArchivedPaper = { archived: true; title: string; slug: string; authors: PublicAuthor[]; reason: string | null; publishedAt: string }
export type Facets = { categories: { slug: string; name: string; description: string | null; count: number }[]; tags: { slug: string; name: string }[]; total: number }
export type PersonCard = {
  slug: string; name: string; headline: string | null; affiliation: string | null; country: string | null; expertise: string[]; identityVerified: boolean; affiliationVerified: boolean; papers: number
}
export type PersonLink = { label: string; url: string }
export type Person = PersonCard & {
  id: string; biography: string | null; interests: string[]; orcid: string | null; links: PersonLink[]; joinedAt: string; own: boolean; isPublic: boolean; allowFollow: boolean; following: boolean
  blocked: boolean; reads: number | null; followers: number | null; publications: PaperCard[]; posts: { slug: string; title: string; summary: string; publishedAt: string }[]
}
export type Post = { id: string; slug: string; title: string; summary: string; body: string; publishedAt: string; updatedAt: string; author: { name: string; slug: string | null; verified: boolean } }
export type Policies = { policies: { slug: string; title: string; body: string; updatedAt: string }[]; minReviewers: number; submissionsOpen: boolean; maxFileMb: number; maxPages: number }
export type MyProfile = z.infer<typeof profileSchema> & { slug: string; restricted: boolean; identityVerified: boolean; affiliationVerified: boolean }
export type Me = { id: string; permissions: string[]; needsMfa: boolean; profile: MyProfile | null; unread: number }
export type Submission = {
  access: "author" | "staff" | "reviewer"; id: string; slug: string; status: PaperStatus; owner: boolean; title: string; abstract: string; keywords: string[]; type: ResearchType | null
  categories: string[]; tags: string[]; language: string; licence: Licence | null; methodology: Partial<Record<MethodField, string>>; references: Reference[]; funding: string | null
  competingInterests: string | null; aiUsed: boolean | null; aiStatement: string | null; declared: boolean; holder: string | null; missing: string[]; peerReviewed: boolean; retracted: boolean
  currentVersion: string | null; publishedVersion: string | null; submittedAt: string | null; publishedAt: string | null; approvedAt: string | null; minReviewers: number; requireScan: boolean
  maxFileMb: number; maxPages: number
  authors: { id: string; name: string; email: string | null; affiliation: string | null; orcid: string | null; corresponding: boolean; consent: "pending" | "confirmed" | "declined"; consentNote: string | null; me: boolean }[]
  versions: { id: string; status: "uploading" | "processing" | "ready" | "failed"; error: string | null; pages: number | null; done: number; scan: "none" | "clean" | "infected"; note: string | null; no: number | null; bytes: number | null; sha256: string | null; createdAt: string; publishedAt: string | null }[]
  supplements: Supplement[]; corrections: Notice[]
  reviews: { id?: string; reviewer?: string | null; status?: string; noConflict?: boolean; dueOn?: string | null; recommendation: keyof typeof RECOMMENDATIONS | null; commentsAuthor: string | null; commentsEditor?: string | null; submittedAt?: string | null; version?: string }[]
  events: { kind: string; from: string | null; to: string | null; message: string | null; internal: string | null; actor: string | null; byStaff: boolean; createdAt: string }[]
}
export type Mine = {
  papers: { id: string; title: string; status: PaperStatus; slug: string; updatedAt: string; owner: boolean; reads: number; missing: number }[]
  consents: { id: string; paper: string; title: string; abstract: string; name: string; affiliation: string | null; authors: PublicAuthor[] }[]
  reviews: { id: string; title: string; abstract: string; status: string; dueOn: string | null }[]
  posts: { id: string; title: string; status: string; slug: string; staffNote: string | null; updatedAt: string }[]
}
export type ReviewTask = {
  id: string; paper: string; version: string; status: "invited" | "accepted" | "declined" | "submitted"; dueOn: string | null; title: string; abstract: string; type: ResearchType; pages: number
  recommendation: string | null; commentsAuthor: string | null; commentsEditor: string | null; authors: { name: string; affiliation: string | null }[]
}
export type MyPost = { id: string; title: string; summary: string; body: string; status: string; staffNote: string | null; slug: string }
export type Notification = { id: number; kind: string; title: string; href: string; read: boolean; createdAt: string }

export const can = (me: Me | null, permission: string) => !!me?.permissions.includes(permission)
export const year = (iso: string) => new Date(iso).getUTCFullYear()
export const paperHref = (s: string) => `/research/research-papers/${s}`
/** The one professional profile (docs/connect.md). Older /research/researchers addresses lead there. */
/** A profile's address is the username alone (lib/usernames.ts). */
export const personHref = (s: string) => `/${s}`

// ---------------------------------------------------------------- the editorial desk
export type DeskPaper = { id: string; title: string; status: PaperStatus; submittedAt: string | null; updatedAt: string; authors: PublicAuthor[]; own: boolean; reviews: number; reports: number; consent: number }
export type Overview = {
  status: Partial<Record<PaperStatus, number>>; updates: number; articles: number; reports: number; overdue: number; researchers: number
  reads: { day: string; count: number }[]; top: { title: string; slug: string; reads: number }[]
}
export type DeskPost = { id: string; title: string; summary: string; status: string; slug: string; author: string; own: boolean; updatedAt: string }
export type DeskPerson = {
  id: string; name: string | null; email: string | null; status: string; slug: string | null; affiliation: string | null; orcid: string | null; researcher: boolean
  identityVerified: boolean; affiliationVerified: boolean; restricted: boolean; roles: string[]; papers: number
}
export type DeskReport = {
  id: string; targetType: "paper" | "researcher" | "post" | "project"; targetId: string; reason: keyof typeof REPORT_REASONS; details: string; contactName: string | null; contactEmail: string | null; reporter: string | null
  status: "open" | "investigating" | "resolved" | "dismissed"; resolution: string | null; createdAt: string; title: string | null; slug: string | null
}
export type LogEntry = { id: number; actor: string | null; action: string; targetType: string | null; targetId: string | null; metadata: unknown; createdAt: string }
export type Term = { slug: string; name: string; description?: string | null; position?: number; active: boolean }
export type Settings = { submissionsOpen: boolean; requireStaffMfa: boolean; requireScan: boolean; minReviewers: number; maxFileMb: number; maxPages: number; categories: Term[]; tags: Term[] }
