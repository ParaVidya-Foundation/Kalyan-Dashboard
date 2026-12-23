import { z } from "zod"
import { REPORT_REASONS } from "@/lib/research/types"
import type { Doc } from "./doc"

/** Shared by the pages, the server actions and the tests: labels, input checks and what the database answers with. */

export const STATUS = {
  draft: "Draft", submitted: "Waiting for review", review: "Under review", revision: "Changes requested", rejected: "Not accepted", approved: "Approved", scheduled: "Scheduled", published: "Published", unpublished: "Taken down", archived: "Archived",
} as const
export type Status = keyof typeof STATUS
/** The author can change the text in these. */
export const EDITABLE: Status[] = ["draft", "revision", "rejected", "unpublished", "published"]

export const PICTURE_WIDTHS = [640, 1280, 1920]
export const MAX_PICTURE_BYTES = 4_000_000
export const articleHref = (slug: string) => `/blogs/${slug}`
/** The writer's own articles. /blogs/write is the editor. */
export const MINE_HREF = "/blogs/edit"
export const editHref = (id: string) => `/blogs/edit/${id}`
export const pictureSrc = (id: string, size: number | "og", ai?: boolean) => `/api/${ai ? "aiblogs" : "blogs"}/pictures/${id}/${size}`

// ---------------------------------------------------------------- input
const uuid = z.uuid()
const line = (max: number) => z.string().trim().max(max)
const version = z.number().int().min(0)
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const slugSchema = line(100).min(3).regex(SLUG, "An address has 3 to 100 small letters, digits or single hyphens.")
export const referenceSchema = z.object({ text: line(600), url: z.union([z.literal(""), line(500).regex(/^https?:\/\/\S+$/i, "Please enter a full web address, starting with https://")]).nullable().transform((v) => v || null) })
export const seoSchema = z.object({ seoTitle: line(70), seoDescription: line(200), slug: z.union([slugSchema, z.literal("").transform(() => null)]).nullable() })
export const mediaSchema = z.object({ alt: line(300) })
export const articleSchema = seoSchema.extend({
  title: line(200), subtitle: line(300), excerpt: line(400), content: z.custom<Doc>((v) => !!v && typeof v === "object" && (v as Doc).type === "doc", "Please check the text."),
  cover: uuid.nullable(), coverAlt: line(300), category: uuid.nullable(), tags: z.array(line(40).min(2)).max(8, "Choose up to 8 tags."), references: z.array(referenceSchema).max(60),
})
export type Article = z.output<typeof articleSchema>
export const saveSchema = z.object({ id: uuid.nullable(), version, key: uuid, manual: z.boolean().default(false), summary: line(300).nullable().default(null), keep: z.boolean().default(false), article: articleSchema })

const when = z.iso.datetime({ offset: true })
export const categorySchema = z.object({ name: line(80).min(2), slug: z.union([slugSchema.max(60), z.literal("")]).default(""), description: line(400).default(""), parent: uuid.nullable(), position: z.number().int().min(0).max(9999), active: z.boolean() })
export const reportSchema = z.object({ targetId: uuid, reason: z.enum(Object.keys(REPORT_REASONS) as [keyof typeof REPORT_REASONS]), details: line(5000).min(20, "Please describe the problem in at least 20 characters."), contactEmail: z.union([z.literal(""), z.email("Please enter a valid e-mail address.")]).optional() })

export const AUTHOR_ACTIONS = ["withdraw", "unpublish", "archive", "unarchive", "delete", "restore", "purge"] as const
export type AuthorAction = (typeof AUTHOR_ACTIONS)[number]
export const ADMIN_ACTIONS = ["start", "approve", "publish", "schedule", "revise", "reject", "unpublish", "feature", "unfeature", "archive", "unarchive", "delete", "restore"] as const
export type AdminAction = (typeof ADMIN_ACTIONS)[number]
export const PUBLISHING = { default: "Normal rules", direct: "Publishes without review", review: "Always reviewed", blocked: "Can't send in articles" } as const
export type Publishing = keyof typeof PUBLISHING

/** Every change apart from saving: the database function, the only arguments it is given, and whether readers may see a difference. */
export const CHANGES = {
  submit: { fn: "blog_submit", live: true, input: z.object({ p_id: uuid, p_version: version, p_at: when.nullable(), p_summary: line(300).nullable() }) },
  act: { fn: "blog_author_act", live: true, input: z.object({ p_id: uuid, p_action: z.enum(AUTHOR_ACTIONS) }) },
  aiSubmit: { fn: "ai_blog_submit", live: true, input: z.object({ p_id: uuid, p_version: version, p_at: when.nullable(), p_summary: line(300).nullable() }) },
  aiAct: { fn: "ai_blog_act", live: true, input: z.object({ p_id: uuid, p_action: z.enum(AUTHOR_ACTIONS) }) },
  adminAct: { fn: "blog_admin_act", live: true, input: z.object({ p_id: uuid, p_action: z.enum(ADMIN_ACTIONS), p_version: version, p_feedback: line(4000).nullable(), p_at: when.nullable() }) },
  category: { fn: "blog_category_save", live: true, input: z.object({ p_id: uuid.nullable(), p: categorySchema }) },
  categoryDelete: { fn: "blog_category_delete", live: true, input: z.object({ p_id: uuid }) },
  tag: { fn: "blog_tag_save", live: true, input: z.object({ p_id: uuid, p_name: line(40).min(2) }) },
  tagDelete: { fn: "blog_tag_delete", live: true, input: z.object({ p_id: uuid }) },
  reportSet: { fn: "blog_report_set", live: false, input: z.object({ p_id: uuid, p_status: z.enum(["resolved", "dismissed"]), p_resolution: line(2000).min(5, "Please write down what was decided.") }) },
  author: { fn: "blog_author_set", live: false, input: z.object({ p_user: uuid, p_publishing: z.enum(Object.keys(PUBLISHING) as [Publishing]), p_note: line(1000).nullable() }) },
  settings: { fn: "blog_settings_set", live: false, input: z.object({ p: z.object({ writingOpen: z.boolean(), reviewAll: z.boolean(), trustedAfter: z.number().int().min(1).max(100) }) }) },
} as const
export type ChangeName = keyof typeof CHANGES
export type ChangeInput<N extends ChangeName> = z.input<(typeof CHANGES)[N]["input"]>

// ---------------------------------------------------------------- output
/** `ai`: a picture of AI Blogs, which are stored apart. */
export type Size = { width: number; height: number; widths: number[]; ai?: boolean }
export type Pictures = Record<string, Size>
export type Picture = Size & { id: string; alt: string }
export type Byline = { name: string; slug: string | null; headline: string | null; photo: string | null; verified: boolean }
export type Term = { slug: string; name: string }
export type Card = {
  id: string; slug: string; title: string; subtitle: string; excerpt: string; cover: Picture | null; category: Term | null; author: Byline; publishedAt: string; readingTime: number; reads: number; featured: boolean
}
export type Reference = { text: string; url: string | null }
export type Published = Card & { content: Doc; references: Reference[]; updatedAt: string; wordCount: number; seoTitle: string; seoDescription: string; pictures: Pictures; tags: Term[]; related: Card[]; papers: { slug: string; title: string }[] }
export type Listing = { total: number; items: Card[] }
export type Facets = { categories: (Term & { description: string | null; count: number })[]; tags: Term[]; total: number }

export type BlogMe = { id: string; manage: boolean; needsMfa: boolean; profile: { name: string; slug: string; public: boolean; restricted: boolean } | null; name: string | null; blocked: boolean; direct: boolean; open: boolean }
export type State = {
  id: string; version: number; status: Status; slug: string; slugAuto: boolean; wordCount: number; readingTime: number; updatedAt: string; held: boolean; scheduledAt: string | null; publishedAt: string | null; deleted: boolean
  live: { version: number; slug: string; at: string } | null
}
export type Review = { decision: "approved" | "revision" | "rejected" | "unpublished" | "archived" | "deleted"; feedback: string | null; version: number; at: string }
export type Full = State & Omit<Article, "slug"> & { createdAt: string; author: { id: string; name: string; slug: string; public: boolean }; pictures: Pictures; reviews: Review[] }
export type Editing = Full & { own: boolean; direct: boolean }
export type Choices = { categories: { id: string; slug: string; name: string; parent: string | null }[]; tags: string[] }
export type MineItem = State & { title: string; reads: number; cover: Picture | null; category: string | null; ownDelete: boolean; author?: string }
/** All AI Blogs: the desk is shared by its administrators. */
export type AiMine = { total: number; items: MineItem[]; stats: { total: number; published: number; drafts: number; scheduled: number } }
export type Mine = { total: number; items: MineItem[]; stats: { total: number; published: number; drafts: number; pending: number; revision: number; reads: number } }
export type RevisionLine = { no: number; version: number; kind: "auto" | "saved" | "submitted" | "published" | "admin"; title: string; summary: string | null; at: string; editor: "author" | "editor" }
export type Revision = Omit<Article, "slug"> & { no: number; at: string; pictures: Pictures }

export type DeskItem = State & { title: string; featured: boolean; reads: number; author: string; authorSlug: string; submittedAt: string | null; category: string | null; reports: number }
export type Overview = {
  total: number; published: number; drafts: number; pending: number; rejected: number; scheduled: number; reads: number; reported: number; authors: number; reads30: number; files: number; popular: { id: string; title: string; reads: number }[]
}
export type DeskArticle = Full & {
  own: boolean; featured: boolean; reads: number; publishing: Publishing; published: { title: string; content: Doc; pictures: Pictures } | null
  reports: { id: string; reason: keyof typeof REPORT_REASONS; description: string; status: string; at: string }[]; log: { action: string; admin: string | null; from: string | null; to: string | null; at: string }[]
}
export type DeskTerms = { categories: { id: string; name: string; slug: string; description: string | null; parent: string | null; position: number; active: boolean; count: number }[]; tags: { id: string; name: string; slug: string; count: number }[] }
export type DeskReport = { id: string; blog: string; title: string; author: string; reason: keyof typeof REPORT_REASONS; description: string; contact: string | null; reporter: string | null; status: string; resolution: string | null; at: string }
export type DeskAuthor = { id: string; name: string; slug: string; publishing: Publishing; note: string | null; articles: number; published: number; approved: number; rejected: number; reads: number; last: string | null }
export type Settings = { writingOpen: boolean; reviewAll: boolean; trustedAfter: number }
export type LogLine = { id: number; admin: string | null; action: string; blog: string | null; title: string | null; old: Record<string, unknown>; new: Record<string, unknown>; at: string }
