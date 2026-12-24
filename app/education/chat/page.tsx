import type { Metadata } from "next";
import { redirect } from "next/navigation";
import BookGrid from "@/components/education/Book/BookGrid";
import Chat from "@/components/education/Book/chat";
import { ScriptureCards } from "@/components/education/Book/ScriptureCards";
import { ScriptureChat } from "@/components/scripture/chat";
import { ScriptureFrame } from "@/components/scripture/frame";
import { BOOKS } from "@/lib/books/catalog";
import { SUBJECTS, type Subject } from "@/lib/books/subjects";
import { MAX_QUESTION } from "@/lib/books/types";
import { SCHOOL_IDS } from "@/lib/scripture/catalog";
import { getBookManager } from "@/lib/server/books/library";
import { SCRIPTURES } from "@/lib/server/scripture/catalog";
import { createScriptureStore } from "@/lib/server/scripture/store";

export const metadata: Metadata = { title: "Ask the Books", robots: { index: false, follow: true } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** `?book=` chooses the book to ask, `?scripture=` the scripture, `?subject=` the books on one subject, `?q=` fills in a question. */
export default async function Page({ searchParams }: Props) {
  const { book: slug, scripture, subject, q } = await searchParams;
  const work = SCRIPTURES.find((s) => s.slug === scripture);
  if (work) {
    const staff = !!(await getBookManager().catch(() => null));
    const library = await createScriptureStore(null, staff).library().catch(() => null);
    const editions = library?.editions.filter((e) => e.work === work.slug);
    // No text yet: back to the list. When the library can't be read, asking explains what is wrong.
    if (editions && !editions.length) redirect("/education/Books");
    return (
      <>
        <ScriptureFrame>
          <ScriptureChat key={work.slug} work={{ slug: work.slug, title: work.title }} schools={SCHOOL_IDS.filter((s) => editions?.some((e) => e.school === s))} initialQuestion={typeof q === "string" ? q.slice(0, MAX_QUESTION) : ""} />
        </ScriptureFrame>
        <BookGrid books={[]}><ScriptureCards scriptures={SCRIPTURES} /></BookGrid>
      </>
    );
  }
  const book = BOOKS.find((b) => b.slug === slug);
  return (
    <>
      <Chat key={book?.slug ?? "all"} book={book && { slug: book.slug, title: book.title }} initialSubject={typeof subject === "string" && Object.hasOwn(SUBJECTS, subject) ? (subject as Subject) : undefined} initialQuestion={typeof q === "string" ? q.slice(0, MAX_QUESTION) : ""} />
      <BookGrid books={BOOKS}><ScriptureCards scriptures={SCRIPTURES} /></BookGrid>
    </>
  );
}
