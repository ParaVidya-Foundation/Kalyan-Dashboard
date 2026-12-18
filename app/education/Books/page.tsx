import type { Metadata } from "next";
import { BookCatalog } from "@/components/education/Book/book-catalog";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Vedic Astrology Books",
  description: "Browse and search books on Jyotish, predictive astrology and Vastu by title, author or subject, and ask questions in the book chat.",
  path: "/education/Books",
  image: "education",
});

export default function Page() {
  return <BookCatalog />;
}
