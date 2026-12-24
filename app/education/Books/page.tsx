import type { Metadata } from "next";
import { BookCatalog } from "@/components/education/Book/book-catalog";
import { SCRIPTURES } from "@/lib/server/scripture/catalog";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "The Library of Vedic Wisdom",
  description: "Search books on Jyotish, Vastu, Lal Kitab, numerology and Ayurveda, and the Hindu scriptures, by title, author or topic, and ask AI about the ones ready to chat.",
  path: "/education/Books",
  image: "education",
});

export default function Page() {
  return <BookCatalog scriptures={SCRIPTURES} />;
}
