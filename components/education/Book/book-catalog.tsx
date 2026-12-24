"use client";

import { useRef, useState } from "react";
import BookGrid from "./BookGrid";
import { ScriptureCards, type ScriptureEntry } from "./ScriptureCards";
import { ShelfBar } from "./shelf-bar";
import EduHeroSection from "./eduhero";
import { BOOKS, type Shelf } from "@/lib/books/catalog";
import { matches } from "@/lib/books/search";
import { COLLECTIONS } from "@/lib/scripture/catalog";
import { useTr } from "@/lib/i18n";

/** The book list with a search box and tags that filter it. */
export function BookCatalog({ scriptures }: { scriptures: ScriptureEntry[] }) {
  const tr = useTr();
  const [searchQuery, setSearchQuery] = useState("");
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const query = searchQuery.trim();
  const foundBooks = BOOKS.filter((b) => matches(query, b.title, b.author, b.description, b.category, ...b.shelves, ...(b.tags ?? [])));
  const foundScriptures = scriptures.filter((s) => matches(query, s.title, s.titleSa, s.about, COLLECTIONS[s.collection], "Scriptures"));
  const booksOn = (s: Shelf | null) => (s ? foundBooks.filter((b) => b.shelves.includes(s)) : foundBooks);
  const scripturesOn = (s: Shelf | null) => (!s || s === "Scriptures" ? foundScriptures : []);
  const total = foundBooks.length + foundScriptures.length;
  const list = useRef<HTMLDivElement>(null);
  const choose = (s: Shelf | null) => {
    setShelf(s);
    // Far down a long list, the new list starts from its top.
    if (list.current && list.current.getBoundingClientRect().top < 0) list.current.scrollIntoView({ block: "start" });
  };
  const search = (text: string) => {
    // A new search looks through everything, not only the tag chosen before.
    if (text.trim() !== query) setShelf(null);
    setSearchQuery(text);
  };

  return (
    <div className="bg-gray-50 min-h-screen">
      <EduHeroSection 
        title={tr("The Library of")}
        highlight={tr("Vedic Wisdom")}
        subtitle={tr("Astrology, Vastu, Ayurveda and the sacred scriptures in one place. Find a book, then ask it your question.")}
        searchPlaceholder={tr("Search a book, author or topic")}
        searchButton={tr("Ask AI")}
        onSearchChange={search}
        chatPath="/education/chat"
        onEnter={() => results.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}
        note={!query ? "" : total ? tr("Found: {n}. Press Enter to see them.", { n: total }) : tr("No book found for “{query}”", { query })}
      />
      <ShelfBar barRef={results} shelf={shelf} onChange={choose} count={(s) => booksOn(s).length + scripturesOn(s).length} />
      <div ref={list} className="scroll-mt-32">
        <BookGrid books={booksOn(shelf)} searchQuery={query}>
          {scripturesOn(shelf).length > 0 && <ScriptureCards scriptures={scripturesOn(shelf)} />}
        </BookGrid>
      </div>
    </div>
  );
}
