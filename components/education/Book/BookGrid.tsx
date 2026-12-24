"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useTr } from "@/lib/i18n";
import BookCard from "./BookCard";
import type { CatalogBook } from "@/lib/books/catalog";
import { booksService } from "@/lib/services/books-service";

interface BookGridProps {
  books: CatalogBook[];
  /** What was searched for; the books are already the ones found. */
  searchQuery?: string;
  /** More cards after the books, each an <li>. */
  children?: React.ReactNode;
}

const BookGrid: React.FC<BookGridProps> = ({ books, searchQuery = "", children }) => {
  const tr = useTr();
  /** Books whose text is in the library while the chat is switched on. Only these open a chat. */
  const [askable, setAskable] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let on = true;
    booksService.list().then((found) => on && setAskable(new Set(found.map((b) => b.slug))), () => {});
    return () => {
      on = false;
    };
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 sm:py-10">
      {!books.length && !children && searchQuery ? (
        <div
          className="flex flex-col items-center justify-center py-20 text-center"
        >
          <div className="mb-4 rounded-full bg-gray-100 p-6">
            <svg
              className="h-12 w-12 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9.172 16.172a4 4 0 015.656 0M9 12h6m-3 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
          </div>
          <h3 className="mb-2 text-xl font-semibold text-gray-900">{tr("No book found for “{query}”", { query: searchQuery })}</h3>
          <p className="max-w-md text-gray-600">{tr("Try another spelling or fewer words, or ask AI.")}</p>
          <Link href={`/education/chat?q=${encodeURIComponent(searchQuery)}`} className="mt-5 inline-flex min-h-11 items-center rounded-full bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">{tr("Ask AI")}</Link>
        </div>
      ) : !books.length && !children ? (
        <p className="py-20 text-center text-gray-600">{tr("Books on this topic are coming soon.")}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:gap-8 lg:grid-cols-3">
          {books.map((book) => (
            <li key={book.id}>
              <BookCard
                image={book.image}
                title={book.title}
                author={book.author}
                description={book.description}
                chatHref={askable.has(book.slug) ? `/education/chat?book=${book.slug}` : undefined}
              />
            </li>
          ))}
          {children}
        </ul>
      )}
    </div>
  );
};

export default BookGrid;
