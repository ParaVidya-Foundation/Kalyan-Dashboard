"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { m as motion } from "framer-motion";
import { useTr } from "@/lib/i18n"

export interface AIBlogSidebarProps {
  categories: string[];
  activeCategory?: string;
  onCategoryChange?: (cat?: string) => void;
}

export default function AIBlogSidebar({
  categories,
  activeCategory,
  onCategoryChange,
}: AIBlogSidebarProps) {
  const tr = useTr()
  const year = new Date().getFullYear();

  const handleCatClick = (cat?: string) => onCategoryChange?.(cat);

  const container = {
    hidden: { opacity: 0, y: 6 },
    show: {
      opacity: 1,
      y: 0,
      transition: { staggerChildren: 0.06, delayChildren: 0.06 },
    },
  };

  const fadeUp = {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0, transition: { duration: 0.44, ease: "easeOut" } },
  };

  return (
    <motion.aside
      initial="hidden"
      animate="show"
      variants={container}
      className="contents font-mono lg:sticky lg:top-24 lg:block lg:w-full lg:[@media(max-height:820px)]:static"
      aria-label={tr("Blog sidebar")}
      itemScope
      itemType="https://schema.org/WPSideBar"
    >
        {/* Filters / Topics */}
        <motion.section
          variants={fadeUp as any}
          className="relative order-1 rounded-2xl border border-gray-100 bg-white/80 p-5 font-mono md:col-span-2"
          itemScope
          itemType="https://schema.org/SiteNavigationElement"
          role="region"
          aria-labelledby="filter-heading"
        >
          <h2 id="filter-heading" className="text-base font-semibold text-gray-800">
            {tr("Filter")}
          </h2>

          <div className="mt-3 h-px bg-gray-100" />

          <p className="mt-3 text-xs text-gray-500">{tr("By topic")}</p>

          <motion.ul
            className="mt-3 flex flex-wrap gap-x-4 gap-y-1 lg:block lg:space-y-2"
            aria-label={tr("Topics")}
          >
            <motion.li>
              <button
                onClick={() => handleCatClick(undefined)}
                className={`inline-flex min-h-11 items-center text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 px-1 rounded lg:min-h-8 ${
                  !activeCategory
                    ? "font-medium text-sky-700"
                    : "text-gray-600 hover:text-sky-600"
                }`}
                aria-pressed={!activeCategory}
              >
                <span aria-hidden className="w-4 shrink-0">{!activeCategory && "•"}</span>
                {tr("All")}
              </button>
            </motion.li>

            {categories.map((cat) => (
              <li key={cat}>
                <button
                  onClick={() => handleCatClick(cat)}
                  className={`inline-flex min-h-11 items-center text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 px-1 rounded lg:min-h-8 ${
                    activeCategory === cat
                      ? "font-medium text-sky-700"
                      : "text-gray-600 hover:text-sky-600"
                  }`}
                  aria-pressed={activeCategory === cat}
                >
                  <span aria-hidden className="w-4 shrink-0">{activeCategory === cat && "•"}</span>
                  {cat}
                </button>
              </li>
            ))}
          </motion.ul>
        </motion.section>

        {/* CTA */}
        <motion.section
          variants={fadeUp as any}
          className="order-3 rounded-2xl border border-gray-100 bg-white/70 p-5 font-mono lg:mt-6"
          role="region"
          aria-labelledby="cta-heading"
        >
          <h3 id="cta-heading" className="text-base font-semibold text-gray-800">
            {tr("Got an idea?")}
          </h3>
          <p className="mt-2 text-sm text-gray-600">
            {tr("Think it. Build it. Ship it — fast.")}
          </p>

          <Link
            href="/contact"
            className="mt-4 inline-flex items-center justify-between min-h-11 w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 hover:bg-sky-600 hover:text-white transition-colors"
            aria-label={tr("Reach out")}
          >
            <span>{tr("Reach out")}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </motion.section>

        {/* About */}
        <motion.section
          variants={fadeUp as any}
          className="order-3 rounded-2xl border border-gray-100 bg-white/70 p-5 font-mono lg:mt-6"
          itemScope
          itemType="https://schema.org/AboutPage"
          role="region"
          aria-labelledby="about-heading"
        >
          <h3 id="about-heading" className="text-base font-semibold text-gray-800">
            {tr("About")}
          </h3>
          <p className="mt-2 text-sm text-gray-600 leading-relaxed">
            I'm <strong className="font-medium">{tr("Kalyan")}</strong>{" "}{tr("— weaving AI with Vedic Astrology to build thoughtful products.")}
          </p>

          <Link
            href="/research/blogs"
            className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-sky-700 hover:underline"
            aria-label={tr("Read more about Kalyan")}
          >
            {tr("Learn more →")}
          </Link>

          <div className="mt-2 text-xs text-gray-500">
            <time suppressHydrationWarning dateTime={String(year)}>{year}</time>
          </div>
        </motion.section>
      </motion.aside>
  );
}
