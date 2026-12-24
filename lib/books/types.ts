import { z } from "zod"
import { SUBJECT_IDS } from "./subjects"

/** Contracts of the book APIs, shared by the browser client and the route handlers. */

export const MAX_QUESTION = 500
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(100)

export const bookChatRequestSchema = z.object({
  question: z.string().trim().min(2, "Please type a question.").max(MAX_QUESTION, `Please keep questions under ${MAX_QUESTION} characters.`),
  /** Limit the answer to one book; leave out to search every book. */
  book: slug.nullish(),
  /** Limit the answer to books on one subject. */
  subject: z.enum(SUBJECT_IDS).nullish(),
  /** Continue this conversation, so "why is that?" is understood. */
  conversationId: z.uuid().nullish(),
})
export type BookChatRequest = z.input<typeof bookChatRequestSchema>

export type BookSource = {
  n: number
  slug: string
  title: string
  author: string
  chapter: string | null
  /** "p. 123" as printed, or "file page 45" when the book prints no number we could read. */
  page: string | null
  /** Exact words from the book that support the answer. */
  excerpt: string
}

/** "answered"; "not_in_books": searched, no support; "not_available": that book has no text loaded yet. */
export type BookAnswerStatus = "answered" | "not_in_books" | "not_available"

export type BookAnswer = {
  conversationId: string | null
  status: BookAnswerStatus
  answer: string
  sources: BookSource[]
  followUps: string[]
}

export type LibraryBook = { slug: string; title: string; author: string; pages: number; subjects: string[] }
export type BookMessage = { role: "user" | "assistant"; content: string; sources: BookSource[]; followUps: string[] }

/** A search result: the book's own words and where they stand. */
export type BookPassage = { slug: string; title: string; author: string; chapter: string | null; page: string | null; text: string; similarity: number; keywordRank: number }

// ---- Admin
export const BOOK_FILE_TYPES = {
  pdf: "application/pdf",
  epub: "application/epub+zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain",
} as const
export const MAX_BOOK_BYTES = 50 * 1024 * 1024

export const bookUploadSchema = z.object({
  slug,
  title: z.string().trim().min(1).max(300),
  author: z.string().trim().min(1).max(300),
  rights: z.string().trim().min(3, "State why this text may be used, for example: public domain.").max(500),
  fileKind: z.enum(["pdf", "epub", "docx", "txt"]),
  fileSize: z.int().positive().max(MAX_BOOK_BYTES, "Files can be up to 50 MB."),
})
export type BookUpload = z.infer<typeof bookUploadSchema>
export const bookActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("process"), ingestionId: z.uuid() }),
  z.object({ action: z.literal("publish") }),
  z.object({ action: z.literal("unpublish") }),
  /** Build the search index again; `reread` also reads the file again. */
  z.object({ action: z.literal("reprocess"), reread: z.boolean().default(false) }),
  z.object({ action: z.literal("retry") }),
  z.object({
    action: z.literal("details"),
    title: z.string().trim().min(1).max(300),
    author: z.string().trim().min(1).max(300),
    rights: z.string().trim().min(3, "State why this text may be used, for example: public domain.").max(500),
    subjects: z.array(z.enum(SUBJECT_IDS)).max(12),
    visibility: z.enum(["staff", "public"]),
  }),
])
export type BookAction = z.input<typeof bookActionSchema>
export const bookSearchSchema = z.object({ question: z.string().trim().min(2, "Please type a question.").max(MAX_QUESTION), subject: z.enum(SUBJECT_IDS).nullish(), bookId: z.uuid().nullish() })
