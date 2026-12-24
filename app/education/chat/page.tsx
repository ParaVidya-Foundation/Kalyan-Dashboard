import type { Metadata } from "next";
import BookGrid from "@/components/education/Book/BookGrid";
import Chat from "@/components/education/Book/chat";
import { BOOKS } from "@/lib/books/catalog";
import { SUBJECTS, type Subject } from "@/lib/books/subjects";
import { MAX_QUESTION } from "@/lib/books/types";

export const metadata: Metadata = { title: "Ask the Books", robots: { index: false, follow: true } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** `?book=` chooses the book to ask, `?subject=` the books on one subject, `?q=` fills in a question. */
export default async function Page({ searchParams }: Props) {
  const { book: slug, subject, q } = await searchParams;
  const book = BOOKS.find((b) => b.slug === slug);
  return (
    <>
      <Chat key={book?.slug ?? "all"} book={book && { slug: book.slug, title: book.title }} initialSubject={typeof subject === "string" && Object.hasOwn(SUBJECTS, subject) ? (subject as Subject) : undefined} initialQuestion={typeof q === "string" ? q.slice(0, MAX_QUESTION) : ""} />
      <BookGrid books={BOOKS} searchQuery="" />
    </>
  );
}
