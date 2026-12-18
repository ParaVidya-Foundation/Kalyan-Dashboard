import type { Metadata } from "next";
import BookGrid from "@/components/education/Book/BookGrid";
import Chat from "@/components/education/Book/chat";
import { BOOKS } from "@/lib/books/catalog";
import { MAX_QUESTION } from "@/lib/books/types";

export const metadata: Metadata = { title: "Ask the Books", robots: { index: false, follow: true } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** `?book=` chooses the book to ask, `?q=` fills in a question. */
export default async function Page({ searchParams }: Props) {
  const { book: slug, q } = await searchParams;
  const book = BOOKS.find((b) => b.slug === slug);
  return (
    <>
      <Chat key={book?.slug ?? "all"} book={book && { slug: book.slug, title: book.title }} initialQuestion={typeof q === "string" ? q.slice(0, MAX_QUESTION) : ""} />
      <BookGrid books={BOOKS} searchQuery="" />
    </>
  );
}
