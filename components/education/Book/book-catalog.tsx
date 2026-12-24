"use client";

import { useState } from "react";
import BookGrid from "./BookGrid";
import { OnlineBooks } from "../library/online-books";
import EduHeroSection from "./eduhero";
import { BOOKS } from "@/lib/books/catalog";

/** The book list with a search box that filters it. */
export function BookCatalog() {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <div className="bg-gray-50 min-h-screen">
      <EduHeroSection title="Vedic Astrology" highlight="Books" subtitle="Browse books on Jyotish, Vastu and related subjects, and ask questions in the book chat." onSearchChange={setSearchQuery} />
      <OnlineBooks searchQuery={searchQuery} />
      <BookGrid books={BOOKS} searchQuery={searchQuery} />
    </div>
  );
}
