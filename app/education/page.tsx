import type { Metadata } from "next";
import Link from "next/link";
import BookGrid from "@/components/education/Book/BookGrid";
import EduHeroSection from "@/components/education/Book/eduhero";
import TestSection from "@/components/education/test/testsection";
import { LibraryTeaser } from "@/components/education/library/library-teaser";
import { BOOKS } from "@/lib/books/catalog";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Learn Vedic Astrology: Library, Roadmap and Quiz",
  description: "Start learning Vedic astrology: look up Jyotish terms in the library, follow a step-by-step roadmap, test yourself with a quiz and find books to study.",
  path: "/education",
  image: "education",
});

export default function Page() {
  return (
    <div className="bg-gray-50 min-h-screen">
      <EduHeroSection
        title="Learn"
        highlight="Vedic Astrology"
        subtitle="Look up terms in the library, follow a study roadmap and test what you know."
        searchPath="/education/library"
        searchPlaceholder="Search planets, houses, yogas..."
        searchButton="Search library"
      />
      <LibraryTeaser />
      <section aria-labelledby="education-books" className="pt-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-3 px-4">
          <h2 id="education-books" className="text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">Books to study</h2>
          <Link href="/education/Books" className="text-sm font-semibold text-blue-700 hover:underline">See all books</Link>
        </div>
        <BookGrid books={BOOKS.slice(0, 3)} />
      </section>
      <nav aria-label="Study path" className="mx-auto mb-10 max-w-7xl px-4">
        <Link href="/education/test/Roadmap" className="text-sm font-semibold text-blue-700 hover:underline">Follow the Vedic astrology roadmap</Link>
      </nav>
      <TestSection />
    </div>
  );
}
