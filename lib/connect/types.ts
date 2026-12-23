import type { NoteData } from "@/lib/notices/types"
import { z } from "zod"
import { cleanText } from "@/lib/account/details"
import { isOrcid, webUrl, type PaperCard } from "@/lib/research/types"

/** KALYAN Connect, shared by the server and the browser. The database checks all of this again (supabase/migrations/20261219*). */

export const KINDS = { member: "Member", student: "Student", astrologer: "Astrologer", researcher: "Researcher", teacher: "Teacher", author: "Author", institution: "Institution" } as const
export type Kind = keyof typeof KINDS
export const SYSTEMS = {
  parashari: "Parashari", jaimini: "Jaimini", kp: "KP system", tajika: "Tajika", nadi: "Nadi", "lal-kitab": "Lal Kitab", prashna: "Prashna", muhurta: "Muhurta", mundane: "Mundane astrology", western: "Western astrology",
} as const
export type System = keyof typeof SYSTEMS
/** In their own script, so nobody has to find their language in someone else's. */
export const LANGUAGES = {
  en: "English", hi: "हिन्दी", sa: "संस्कृतम्", bn: "বাংলা", mr: "मराठी", te: "తెలుగు", ta: "தமிழ்", gu: "ગુજરાતી", kn: "ಕನ್ನಡ", ml: "മലയാളം", pa: "ਪੰਜਾਬੀ", or: "ଓଡ଼ିଆ", as: "অসমীয়া", ur: "اردو", ne: "नेपाली", si: "සිංහල",
} as const
export type Language = keyof typeof LANGUAGES

export const AUDIENCES = { public: "Everyone", members: "Signed-in members", followers: "My followers", private: "Only me" } as const
export type Audience = keyof typeof AUDIENCES
/** Who can see the profile at all. "Followers" alone would hide it from anyone who might follow. */
export const PROFILE_AUDIENCES = { public: "Everyone", members: "Signed-in members", private: "Only me" } as const
export type ProfileAudience = keyof typeof PROFILE_AUDIENCES
/** Birth details: everyone, followers, or nobody. */
export const BIRTH_AUDIENCES = { public: "Everyone", followers: "My followers", private: "Only me" } as const
export type BirthAudience = keyof typeof BIRTH_AUDIENCES
/** Parts of a profile with a setting of their own, and what applies until the owner chooses. */
export const SECTIONS = {
  photo: { label: "Profile photo", start: "public" },
  cover: { label: "Cover image", start: "public" },
  about: { label: "About", start: "public" },
  fields: { label: "Systems, expertise and interests", start: "public" },
  skills: { label: "Skills and endorsements", start: "public" },
  education: { label: "Education", start: "public" },
  experience: { label: "Experience", start: "public" },
  affiliations: { label: "Affiliations", start: "public" },
  location: { label: "City, state and country", start: "public" },
  languages: { label: "Languages", start: "public" },
  links: { label: "Links and ORCID", start: "public" },
  projects: { label: "Projects", start: "public" },
  achievements: { label: "Achievements", start: "public" },
  network: { label: "Lists of my followers and who I follow", start: "members" },
  mutual: { label: "Being shown as a mutual follower", start: "members" },
} as const satisfies Record<string, { label: string; start: Audience }>
export type SectionKey = keyof typeof SECTIONS

export const BODIES = ["Ascendant", "Sun", "Moon", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"] as const
export type Body = (typeof BODIES)[number]
/** Each birth detail has its own permission. All start as "Only me". */
export const BIRTH_PARTS = { date: "Date of birth", time: "Exact time of birth", place: "Place of birth", chart: "Birth chart", placements: "Selected placements" } as const
export type BirthPart = keyof typeof BIRTH_PARTS

export const TOPICS = {
  followers: "New followers", endorsements: "Endorsements", research: "New papers and articles by people I follow",
  updates: "New affiliations of people who follow each other with me", projects: "Project invitations, applications and credits",
} as const
export type Topic = keyof typeof TOPICS

/** What a notification says above its title. The kinds of the research pages come first. */
export const NOTES: Record<string, string> = {
  consent_needed: "You are named as a co-author", consent_given: "A co-author agreed", consent_declined: "A co-author didn't agree", review_in: "A review report arrived", review_invited: "You are asked for a review",
  report_closed: "Your report was handled", notice: "A notice was added to your paper", decision_screen: "Your paper is being screened", decision_review: "Your paper went to review", decision_revise: "The editors ask for changes",
  decision_reject: "Your paper wasn't accepted", decision_reopen: "Your paper is open again", decision_approve: "Your paper was approved", decision_publish: "Your paper is published", decision_publish_direct: "Your paper is published",
  decision_publish_version: "A new version is published", decision_archive: "Your paper was archived", decision_restore: "Your paper is back", decision_note: "Message from the editors",
  article_published: "Your article is published", article_rejected: "Your article wasn't accepted", article_archived: "Your article was taken down",
  blog_approved: "Your article was approved", blog_revision: "The editors ask for changes to your article", blog_rejected: "Your article wasn't accepted", blog_published: "Your article is published", blog_scheduled: "Your article has a publication date",
  blog_unpublished: "Your article was taken down", blog_edited: "An editor changed your article", blog_removed: "Your article was deleted",
  new_paper: "New paper by someone you follow", new_article: "New article by someone you follow",
  follower: "Started following you", endorsed: "Endorsed a skill of yours", profile_update: "Has a new affiliation",
  project_apply: "Someone is interested in your project", project_invited: "You are invited to a project", project_answer: "News about a project", project_credit: "Please confirm your credit",
  project_decision_open: "Your project is listed", project_decision_rejected: "Your project wasn't listed", project_decision_removed: "Your project was taken down",
  credential_verified: "We checked your credential", credential_declined: "We couldn't confirm your credential", credential_revoked: "A check was withdrawn", mark_added: "A check was added to your profile", mark_removed: "A check was removed from your profile",
  restricted: "Your profile was restricted", restriction_lifted: "The restriction was lifted", appeal_granted: "Your appeal was accepted", appeal_refused: "Your appeal was turned down",
}

/** The contributor roles of the CRediT taxonomy (credit.niso.org) in plain words, plus translation. */
export const CREDITS = {
  conceptualization: "Idea and aims", methodology: "Method", investigation: "Investigation", "data-curation": "Data", "formal-analysis": "Analysis", software: "Software", validation: "Checking", visualization: "Figures",
  writing: "Writing", editing: "Editing", translation: "Translation", resources: "Materials", supervision: "Supervision", administration: "Coordination",
} as const
export type Credit = keyof typeof CREDITS
export const PROJECT_STATUS = { draft: "Draft", submitted: "Waiting for a check", rejected: "Not listed", open: "Looking for people", active: "Under way", completed: "Completed", closed: "Closed", removed: "Taken down" } as const
export type ProjectStatus = keyof typeof PROJECT_STATUS
/** Worked out by the database from published work and confirmed credits. */
export const ACHIEVEMENTS: Record<string, { title: string; text: string }> = {
  first_paper: { title: "Published author", text: "Has a paper in the library" },
  five_papers: { title: "Five papers", text: "Has at least five papers in the library" },
  peer_reviewed: { title: "Peer reviewed work", text: "Has a paper that went through peer review here" },
  hundred_readers: { title: "Widely read", text: "Papers read by at least 100 readers" },
  three_coauthors: { title: "Works with others", text: "Has published with at least three co-authors" },
  first_article: { title: "Article writer", text: "Has an article approved by the editors" },
  led_project: { title: "Project lead", text: "Led a completed project with confirmed contributors" },
  project_credit: { title: "Contributor", text: "Has a confirmed credit in a completed project" },
}
export const CREDENTIAL_KINDS = { qualification: "Qualification", affiliation: "Main affiliation" } as const
export const CREDENTIAL_STATUS = { pending: "Waiting for a check", verified: "Checked", declined: "Not confirmed", revoked: "Check withdrawn" } as const

// ---------------------------------------------------------------- input
const text = (max: number) => z.string().transform(cleanText).pipe(z.string().max(max))
const optional = (max: number) => text(max).nullish().transform((v) => v || null)
const enumOf = <T extends object>(o: T) => z.enum(Object.keys(o) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]])
const unique = <T extends z.ZodType>(item: T, max: number) => z.array(item).max(max, "That is too many entries.").transform((a) => [...new Set(a)])
const words = (max: number, length = 60) => unique(text(length).pipe(z.string().min(1)), max)
const uuid = z.uuid()
const EMPTY_ROW = "Please fill in or remove the empty rows."
const year = z.string().trim().regex(/^(\d{4})?$/, "Please enter years with four digits.").nullish().transform((v) => v || undefined)
const entry = z.object({ title: text(160).pipe(z.string().min(1, EMPTY_ROW)), place: optional(160), from: year, to: year })
const audience = enumOf(AUDIENCES)

export const profileSchema = z.object({
  name: text(100).pipe(z.string().min(2, "Please enter your name.")),
  kind: enumOf(KINDS),
  headline: optional(160),
  biography: optional(4000),
  systems: unique(enumOf(SYSTEMS), 8),
  expertise: words(12),
  interests: words(12),
  skills: words(20),
  languages: unique(enumOf(LANGUAGES), 10),
  affiliation: optional(200),
  affiliations: z.array(z.object({ name: text(160).pipe(z.string().min(1, EMPTY_ROW)), role: optional(120) })).max(6),
  education: z.array(entry).max(12),
  experience: z.array(entry).max(12),
  city: optional(80),
  region: optional(80),
  country: optional(80),
  orcid: optional(60).transform((v) => v?.replace(/^https?:\/\/orcid\.org\//, "") ?? null).refine((v) => v === null || isOrcid(v), "That isn't a valid ORCID iD."),
  links: z.array(z.object({ label: text(40).pipe(z.string().min(1, EMPTY_ROW)), url: webUrl })).max(6),
  audience: enumOf(PROFILE_AUDIENCES),
  privacy: z.partialRecord(enumOf(SECTIONS), audience),
  showMetrics: z.boolean(),
  allowFollow: z.boolean(),
})
export type ProfileInput = z.input<typeof profileSchema>
const birthAudience = enumOf(BIRTH_AUDIENCES)
export const birthSchema = z.object({ date: birthAudience, time: birthAudience, place: birthAudience, chart: birthAudience, placements: birthAudience, show: unique(z.enum(BODIES), 10) })
/** Usernames: what the database accepts, checked here first for a quick answer. */
export { USERNAME } from "@/lib/usernames"
export type BirthInput = z.input<typeof birthSchema>
export const projectSchema = z.object({
  title: text(160).pipe(z.string().min(8, "The title needs at least 8 characters.")),
  summary: text(600).pipe(z.string().min(20, "The summary needs at least 20 characters.")),
  objectives: words(8, 300),
  expertise: words(12),
  systems: unique(enumOf(SYSTEMS), 8),
  roles: z.array(z.object({ name: text(80).pipe(z.string().min(1, EMPTY_ROW)), about: optional(300) })).max(8),
})
export type ProjectInput = z.input<typeof projectSchema>
const note = optional(1000)

/** Every change the Connect pages can ask for: the database function, and the only arguments it is given. */
export const CHANGES = {
  join: { fn: "connect_join", input: z.object({ p_name: text(100).pipe(z.string().min(2, "Please enter your name.")), p_kind: enumOf(KINDS) }) },
  profile: { fn: "connect_profile_save", input: z.object({ p: profileSchema }) },
  username: { fn: "connect_username_set", input: z.object({ p_slug: text(30).pipe(z.string().min(3, "A username has 3 to 30 letters or single hyphens.").regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "A username has 3 to 30 letters or single hyphens.")) }) },
  profileAudience: { fn: "connect_audience_set", input: z.object({ p_audience: enumOf(PROFILE_AUDIENCES) }) },
  follow: { fn: "connect_follow", input: z.object({ p_user: uuid, p_on: z.boolean() }) },
  removeFollower: { fn: "connect_follower_remove", input: z.object({ p_user: uuid }) },
  endorse: { fn: "connect_endorse", input: z.object({ p_user: uuid, p_skill: text(60), p_on: z.boolean() }) },
  hideEndorsement: { fn: "connect_endorsement_hide", input: z.object({ p_endorser: uuid, p_skill: text(60) }) },
  read: { fn: "connect_notification_read", input: z.object({ p_id: z.number().int().positive().nullable(), p_read: z.boolean() }) },
  mute: { fn: "connect_mute", input: z.object({ p_muted: unique(enumOf(TOPICS), 5) }) },
  credential: {
    fn: "connect_credential_add",
    input: z.object({
      p: z.object({
        kind: enumOf(CREDENTIAL_KINDS), title: optional(200), issuer: optional(200), year: year.transform((v) => (v ? Number(v) : null)).refine((v) => v === null || (v >= 1900 && v <= 2100), "Please enter years with four digits."),
        evidence: text(1000).pipe(z.string().min(10, "Please say where we can check this.")),
      }).refine((v) => v.kind === "affiliation" || (v.title?.length ?? 0) >= 2, "Please enter the qualification."),
    }),
  },
  removeCredential: { fn: "connect_credential_remove", input: z.object({ p_id: uuid }) },
  appeal: { fn: "connect_appeal", input: z.object({ p_message: text(3000).pipe(z.string().min(20, "Please write at least 20 characters.")) }) },
  project: { fn: "connect_project_save", input: z.object({ p_id: uuid.nullable(), p: projectSchema, p_submit: z.boolean() }) },
  projectStatus: { fn: "connect_project_status", input: z.object({ p_id: uuid, p_status: z.enum(["open", "active", "completed", "closed"]) }) },
  projectDelete: { fn: "connect_project_delete", input: z.object({ p_id: uuid }) },
  apply: { fn: "connect_project_apply", input: z.object({ p_id: uuid, p_role: optional(80), p_note: note }) },
  leave: { fn: "connect_project_leave", input: z.object({ p_id: uuid }) },
  invite: { fn: "connect_project_invite", input: z.object({ p_id: uuid, p_user: uuid, p_role: text(80) }) },
  reply: { fn: "connect_project_reply", input: z.object({ p_id: uuid, p_accept: z.boolean() }) },
  contributor: { fn: "connect_project_person", input: z.object({ p_id: uuid, p_user: uuid, p_accept: z.boolean() }) },
  credit: { fn: "connect_project_credit", input: z.object({ p_id: uuid, p_user: uuid, p_credits: unique(enumOf(CREDITS), 14) }) },
  confirmCredit: { fn: "connect_project_credit_confirm", input: z.object({ p_id: uuid, p_on: z.boolean() }) },
  // Staff. The database asks for the permission and the two-step sign-in.
  decideCredential: { fn: "connect_credential_decide", input: z.object({ p_id: uuid, p_status: z.enum(["verified", "declined", "revoked"]), p_note: note }) },
  decideProject: { fn: "connect_project_decide", input: z.object({ p_id: uuid, p_action: z.enum(["approve", "reject", "remove"]), p_note: note }) },
  decideAppeal: { fn: "connect_appeal_decide", input: z.object({ p_id: uuid, p_grant: z.boolean(), p_note: optional(2000) }) },
  restrict: { fn: "connect_restrict", input: z.object({ p_user: uuid, p_kind: z.enum(["restriction", "suspension"]), p_on: z.boolean(), p_reason: note }) },
} as const
export type ChangeName = keyof typeof CHANGES
export type ChangeInput<N extends ChangeName> = z.input<(typeof CHANGES)[N]["input"]>

// ---------------------------------------------------------------- output of the database functions
export type Marks = { email: boolean; identity: boolean; affiliation: boolean; qualification: boolean }
export type Card = {
  id: string; slug: string; name: string; kind: Kind; headline: string | null; affiliation: string | null; city: string | null; region: string | null; country: string | null; systems: System[]; expertise: string[]
  photo: string | null; marks: Marks; papers: number
}
/** Someone whose profile the viewer may not see, but whom they have to be able to answer or let go. */
export type Contact = (Card | { id: string; slug: null; name: string | null; kind: Kind; headline: string | null }) & { since?: string; following?: boolean; followsYou?: boolean }
export type Named = { name: string; slug: string }
export type Entry = { title: string; place?: string; from?: string; to?: string }
export type Birth = { date?: string; time?: string; place?: string; chart?: Record<Body, number>; placements?: Partial<Record<Body, number>> }
export type Person = Card & {
  own: boolean; audience: Audience | null; restricted: boolean; indexed: boolean; joinedAt: string; cover: string | null; biography: string | null; interests: string[]; education: Entry[]; experience: Entry[]
  affiliations: { name: string; role?: string }[]; languages: Language[]; links: { label: string; url: string }[]; orcid: string | null
  credentials: { title: string; issuer: string | null; year: number | null; checkedAt: string }[]
  skills: { skill: string; count: number; mine: boolean; by: (Named & { id: string })[] }[]
  birth: Birth | null; allowFollow: boolean; following: boolean; followsYou: boolean; blocked: boolean; followers: number | null; followingCount: number | null; lists: boolean; reads: number | null
  mutual: { count: number; names: Named[] }; publications: PaperCard[]; posts: { slug: string; title: string; summary: string; publishedAt: string }[]; coauthors: (Named & { papers: number })[]
  projects: { slug: string; title: string; status: ProjectStatus; lead: boolean; role?: string | null; credits: Credit[]; updatedAt: string }[]
  achievements: { key: string; at: string | null }[]
}
/** An old username: where the profile is now. */
export type Moved = { moved: string }
export type Found<T> = { total: number; items: T[] }
export type Listed = Card & { following: boolean; mutual: number }
export type Suggested = Listed & { why: { mutual: number; coauthor: boolean; systems: System[]; topics: string[]; place: boolean } }
export type Suggestions = { people: Suggested[]; papers: PaperCard[] }
export type NetworkView = "followers" | "following" | "mutual" | "blocked"
export type Network = Found<Contact> & { shown: number }
export type Credential = { id: string; kind: keyof typeof CREDENTIAL_KINDS; title: string; issuer: string | null; year: number | null; status: keyof typeof CREDENTIAL_STATUS; note: string | null; createdAt: string }
export type MyProfile = Omit<ProfileInput, "audience"> & { audience: ProfileAudience; slug: string; cover: string | null; restricted: boolean; marks: Marks; privacy: Partial<Record<SectionKey, Audience>> }
export type MyBirth = Record<BirthPart, BirthAudience> & { show: Body[]; current: boolean }
export type Me = { id: string; email: boolean; hasChart: boolean; photo: string | null; profile: MyProfile | null; birth: MyBirth | null; credentials: Credential[] }
export type Note = { id: number; kind: string; title: string; href: string; read: boolean; createdAt: string; /** Text in parts, for calendar, personal, reminder and account notices. */ data?: NoteData | null; priority?: number }
/** What connect_follow answers: the state as stored. */
export type FollowState = { following: boolean; followsYou: boolean; followers: number | null }
/** `more`: the coming days are being worked out right now, so ask again in a moment. */
export type BellNews = { unread: number; items: Note[]; more?: boolean }
export type Notes = BellNews & { muted: Topic[] }
export type Standing = { suspended: boolean; restricted: boolean; reason: string | null; appeals: { status: "open" | "granted" | "refused"; message: string; note: string | null; createdAt: string; decidedAt: string | null }[] }
export type Role = { name: string; about?: string }
export type ProjectCard = {
  id: string; slug: string; title: string; summary: string; status: ProjectStatus; expertise: string[]; systems: System[]; roles: Role[]; updatedAt: string; lead: { name: string; slug: string | null; identity: boolean }; contributors: number
}
export type ProjectState = "interested" | "applied" | "invited" | "accepted" | "declined" | "withdrawn" | "removed"
export type QueueItem = { id: string; name: string; slug: string | null; headline: string | null; state: ProjectState; role: string | null; note: string | null; credits: Credit[]; confirmed: boolean; at: string }
export type Project = ProjectCard & {
  objectives: string[]; own: boolean; staffNote: string | null; approved: boolean; completedAt: string | null; mine: { state: ProjectState; role: string | null; credits: Credit[]; confirmed: boolean } | null
  people: (Named & { role: string | null; credits: Credit[] })[]; queue: QueueItem[] | null
}
export type MyProjects = {
  led: { id: string; slug: string; title: string; status: ProjectStatus; staffNote: string | null; updatedAt: string; waiting: number }[]
  joined: { id: string; slug: string; title: string; status: ProjectStatus; state: ProjectState; role: string | null; credits: Credit[]; confirmed: boolean; updatedAt: string }[]
}
export type DeskCredential = Credential & { evidence: string | null; person: { id: string; name: string; affiliation: string | null }; own: boolean }
export type DeskProject = ProjectCard & { objectives: string[]; staffNote: string | null; own: boolean }
export type DeskAppeal = { id: string; kind: "restriction" | "suspension"; message: string; status: "open" | "granted" | "refused"; note: string | null; createdAt: string; person: { id: string; name: string | null }; reason: string | null; by: string | null; own: boolean }
export type Case = {
  id: string; name: string | null; slug: string | null; kind: Kind | null; headline: string | null; biography: string | null; affiliation: string | null; audience: Audience | null; links: { label: string; url: string }[]; joinedAt: string | null
  status: string; restricted: boolean; canRestrict: boolean; canSuspend: boolean
  reports: { id: string; reason: string; status: string; details: string; resolution: string | null; createdAt: string }[]
  sanctions: { kind: "restriction" | "suspension"; reason: string; by: string | null; createdAt: string; liftedAt: string | null }[]
}

export const projectHref = (slug: string) => `/projects/${slug}`
/** The tag changes with the file, so a new photo is fetched again. */
export const imageHref = (slug: string, kind: "photo" | "cover", tag: string) => `/api/people/${slug}/${kind}?v=${tag}`
export const audienceOf = (privacy: Partial<Record<SectionKey, Audience>>, key: SectionKey): Audience => privacy[key] ?? SECTIONS[key].start

type Params = Record<string, string | string[] | undefined>
/** The filters of the people list, as they appear in its address. */
export const PEOPLE_FILTERS = ["q", "kind", "system", "field", "interest", "language", "place", "verified"] as const
export type PeopleFilters = Partial<Record<(typeof PEOPLE_FILTERS)[number], string>>
/** Single, short, known values only: an unknown type or system is left out. */
export function peopleFilters(params: Params): PeopleFilters {
  const known: Partial<Record<string, object>> = { kind: KINDS, system: SYSTEMS, language: LANGUAGES, verified: { "1": 1 } }
  return Object.fromEntries(PEOPLE_FILTERS.flatMap((name) => {
    const value = cleanText([params[name]].flat()[0] ?? "").slice(0, 100)
    return value && (!known[name] || Object.hasOwn(known[name], value)) ? [[name, value]] : []
  }))
}
