"use client";

import React, { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { m as motion } from "framer-motion";
import Image from "next/image";
import EduSearchBox from "../../education/Book/edusearchbox";
import { ResearchTopics } from "./researchtopics";
import { useTr } from "@/lib/i18n"
import { searchHref, type Filters } from "@/lib/research/search"

interface PaperHeroSectionProps {
  filters: Filters;
}

export const PaperHeroSection: React.FC<PaperHeroSectionProps> = ({ filters }) => {
  const tr = useTr()
  const [searchKey, setSearchKey] = useState(0);

  const router = useRouter();
  // The search box also reports when it appears, still empty: only a change starts a search.
  const last = useRef("");
  const handleSearch = useCallback((val: string) => {
    const q = val.trim();
    if (q === last.current) return;
    last.current = q;
    router.replace(searchHref({ q }), { scroll: false });
  }, [router]);

  const handleTopicClick = (topic: string) => {
    // Force re-render of search box by changing key
    setSearchKey(prev => prev + 1);
    last.current = "";
    router.replace(searchHref(filters.q === topic ? {} : { q: topic }), { scroll: false });
  };

  return (
    <section className="relative flex flex-col items-center justify-center px-4 pt-18 pb-20 text-center sm:pt-36 overflow-hidden">
      
      {/* Announcement Badge */}
      <motion.div className="mb-4 inline-flex items-center gap-2 rounded-full border border-blue-200/70 bg-white/80 px-3 py-1 text-xs font-medium text-gray-700 backdrop-blur-sm shadow-sm">
          <a
            href="https://paravidyafoundation.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 hover:text-blue-600 transition-colors"
          >
            <Image
              src="/Logo/ParavidyaFoundation.png"
              alt={tr("ParaVidya Foundation")}
              width={20}
              height={20}
              className="object-contain"
            />
            <span>{tr("Backed by ParaVidya Foundation")}</span>
          </a>
        </motion.div>

      {/* Hero Heading */}
      <motion.h1
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="mx-auto max-w-3xl text-3xl font-bold leading-tight text-gray-900 sm:text-5xl md:text-6xl"
      >
        {tr("World's Largest")}{" "}<br />
        <span className="relative inline-block">
          <span className="relative z-10 rounded-sm bg-yellow-300 px-2 py-0.5">
            {tr("Astrology Research Paper")}
          </span>
        </span>
        <br />
        {tr("Collection")}
      </motion.h1>

      {/* Search Bar */}
      <motion.div
        key={`search-${searchKey}`}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
        className="mt-10 w-full max-w-2xl"
      >
        <EduSearchBox
          placeholder={tr("Search Your Topic")}
          buttonText={tr("Start with AI")}
          onSearch={handleSearch}
          enableRealtimeSearch={true}
          redirectTo={undefined}
        />
      </motion.div>

      {/* Topics */}
      <ResearchTopics onTopicClick={handleTopicClick} selectedTopic={filters.q} />

      {/* Background Effects */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_0%,rgba(59,130,246,0.08)_0%,transparent_70%)]"></div>
      <div className="pointer-events-none absolute inset-0 -z-20 bg-[url('https://www.toptal.com/designers/subtlepatterns/uploads/memphis-mini.png')] opacity-10"></div>
    </section>
  );
};
