import { z } from "zod"
import { SCHOOL_IDS, type School } from "./catalog"

/** Contracts of the scripture APIs, shared by the browser and the route handlers. */

export const MAX_QUESTION = 600
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(80)
export const scriptureRequestSchema = z.object({
  question: z.string().trim().min(2, "Please type a question.").max(MAX_QUESTION, `Please keep questions under ${MAX_QUESTION} characters.`),
  works: z.array(slug).max(20).default([]),
  schools: z.array(z.enum(SCHOOL_IDS as [School, ...School[]])).max(10).default([]),
  languages: z.array(z.enum(["sa", "en", "hi"])).max(3).default([]),
  conversationId: z.uuid().nullish(),
})
export type ScriptureRequest = z.input<typeof scriptureRequestSchema>
export type ScriptureScope = Pick<z.output<typeof scriptureRequestSchema>, "question" | "works" | "schools" | "languages">

/** Who stands behind a text. Always from the catalogue, never from the model. */
export type Attribution = { edition: string; title: string; kind: "text" | "translation" | "commentary"; language: "sa" | "en" | "hi"; school: School | null; author: string | null; translator: string | null; year: string | null; source: string; sourceUrl: string; licence: string }

/** A verse as the library has it. */
export type VerseCard = {
  work: string
  workTitle: string
  verse: string
  sanskrit: string | null
  roman: string | null
  textFrom: Attribution | null
  translations: { text: string; from: Attribution }[]
  /** Made by the model for this answer; shown with a clear label. */
  aiHindi?: string
  related: { work: string; workTitle: string; verse: string; basis: string }[]
}

/** Words of a source that support a paragraph, copied from the library after checking. */
export type Quote = { n: number; work: string; workTitle: string; verse: string; address: string; page: string | null; text: string; from: Attribution }

export type AnswerPart = { role: "explanation" | "school" | "comparison"; school: School | null; text: string; quotes: number[] }

export type ScriptureAnswer = {
  conversationId: string | null
  messageId: number | null
  /** not_found: searched, no support. no_such_verse: the number does not exist. not_available: nothing loaded. */
  /** verses_only: no explanation, because the AI service is off or its allowance is used up. */
  status: "answered" | "verses_only" | "not_found" | "no_such_verse" | "not_available"
  message: string
  parts: AnswerPart[]
  verses: VerseCard[]
  quotes: Quote[]
  /** Schools asked for that have no text here on this. */
  silent: School[]
  missing: string
  followUps: string[]
}

export type ScriptureEvent = { type: "stage"; stage: "searching" | "writing" } | { type: "verses"; verses: VerseCard[] } | { type: "answer"; answer: ScriptureAnswer } | { type: "error"; message: string; status: number }

export type ScriptureMessage = { id: number; role: "user"; text: string } | { id: number; role: "assistant"; saved: boolean; answer: ScriptureAnswer }
export type ConversationSummary = { id: string; title: string; updatedAt: string }
export type SavedAnswer = { id: number; conversationId: string; question: string; excerpt: string; savedAt: string }
