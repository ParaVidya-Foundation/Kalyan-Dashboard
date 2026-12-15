"use client";

import React, { useState } from "react";
import BookGrid from "@/components/education/Book/BookGrid";
import EduHeroSection from "@/components/education/Book/eduhero";
import { BOOKS } from "@/lib/books/catalog";

export default function Page() {
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <main className="bg-gray-50 min-h-screen">
      <EduHeroSection onSearchChange={setSearchQuery} />
      <BookGrid books={BOOKS} searchQuery={searchQuery} />
      
    </main>
  );
}
