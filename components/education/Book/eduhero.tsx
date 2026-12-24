"use client";

import React from "react";
import EduSearchBox from "./edusearchbox";
import Image from "next/image";

interface EduHeroSectionProps {
  title: string;
  /** Second line of the heading. */
  highlight: string;
  subtitle: string;
  /** Where a submitted search goes. Without it the search only filters this page. */
  searchPath?: string;
  searchPlaceholder?: string;
  searchButton?: string;
  onSearchChange?: (query: string) => void;
  /** Where the button asks AI. Enter then only searches. */
  chatPath?: string;
  onEnter?: () => void;
  /** Said under the search box, such as how much was found. */
  note?: string;
}

const EduHeroSection: React.FC<EduHeroSectionProps> = ({ title, highlight, subtitle, searchPath, searchPlaceholder, searchButton, onSearchChange, chatPath, onEnter, note }) => {
  const handleSearchSubmit = (value: string) => {
    if (onSearchChange) {
      onSearchChange(value);
    }
  };

  return (
    <section
    className="relative mx-auto w-[95%] overflow-hidden rounded-b-[25px] bg-gradient-to-b from-white via-blue-100 to-blue-200 py-20 sm:py-28 shadow-[0_10px_36px_0_rgba(0,0,0,0.16),_0_0_0_1px_rgba(0,0,0,0.06)]"
    // eslint-disable-next-line react/forbid-dom-props
    style={{
      WebkitMaskImage:
        "linear-gradient(to bottom, transparent 0%, black 15%, black 100%)",
      maskImage:
        "linear-gradient(to bottom, transparent 0%, black 15%, black 100%)",
    }}
  >
  
      {/* Grid lines background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-b-[25px] bg-[linear-gradient(to_right,rgba(59,130,246,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(59,130,246,0.12)_1px,transparent_1px)] bg-[size:24px_24px]"
      />

      {/* Inverted fade (downward) gradient overlay */}
      <div
        aria-hidden
        className="absolute inset-0 rounded-b-[25px] bg-gradient-to-t from-blue-100 via-white/40 to-transparent"
      />

      <div className="relative mx-auto max-w-5xl px-6 text-center">
        {/* Foundation badge */}
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/70 bg-white/80 px-3 py-1 text-xs font-medium text-gray-700 backdrop-blur-sm shadow-sm">
          <a
            href="https://paravidyafoundation.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 hover:text-blue-600 transition-colors"
          >
            <Image
              src="/Logo/ParavidyaFoundation.png"
              alt="ParaVidya Foundation"
              width={20}
              height={20}
              className="object-contain"
            />
            <span>Backed by ParaVidya Foundation</span>
          </a>
        </div>

        {/* Hero Titles */}
        <h1 className="mt-6 text-4xl font-extrabold leading-tight tracking-tight text-gray-900 sm:text-5xl md:text-6xl">
          {title}{" "}
          <span className="mt-1 block bg-linear-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
            {highlight}
          </span>
        </h1>

        {/* Subtitle */}
        <p className="mx-auto mt-4 max-w-2xl text-base text-gray-600 sm:text-lg">
          {subtitle}
        </p>

        {/* Search box */}
        <div className="mx-auto mt-10 max-w-2xl">
          <EduSearchBox onSearch={handleSearchSubmit} enableRealtimeSearch={!searchPath} redirectTo={searchPath ?? ""} placeholder={searchPlaceholder} buttonText={searchButton} chatPath={chatPath} onEnter={onEnter} />
          {note !== undefined && <p role="status" className="mt-3 min-h-6 text-sm font-medium text-gray-700">{note}</p>}
        </div>
      </div>
    </section>
  );
};

export default EduHeroSection;
