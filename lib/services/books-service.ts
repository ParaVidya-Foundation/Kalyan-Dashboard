/**
 * Book AI Chat. Contract: POST /api/books/chat answers from the text of the books and needs a
 * signed-in user (401 otherwise). Answers are not kept here: each belongs to a conversation.
 */
import type { BookAnswer, BookChatRequest, BookMessage, LibraryBook } from "../books/types"
import { request } from "./http"

let library: Promise<LibraryBook[]> | null = null

export const booksService = {
  /** Books everyone may ask about. Read once per visit; tried again after a failure. */
  list: () =>
    (library ??= request<{ books: LibraryBook[] }>("/api/books").then(
      (r) => r.books,
      (error) => {
        library = null
        throw error
      },
    )),
  ask: (question: BookChatRequest, signal?: AbortSignal) => request<BookAnswer>("/api/books/chat", { method: "POST", body: JSON.stringify(question), signal }),
  conversation: (id: string, signal?: AbortSignal) => request<{ book: string | null; messages: BookMessage[] }>(`/api/books/conversations/${id}`, { signal }),
}
