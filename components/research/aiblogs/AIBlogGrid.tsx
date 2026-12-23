"use client";

import React from "react";
import AIBlogCard, { type AIBlogCardProps } from "./AIBlogCard";
import { AnimatePresence, m as motion } from "framer-motion";
import { useTr } from "@/lib/i18n"

export default function AIBlogGrid({ posts }: { posts: AIBlogCardProps[] }) {
  const tr = useTr()
  const [shown, setShown] = React.useState(12)
  const safePosts = Array.isArray(posts) ? posts.filter(Boolean) : [];

  return (
    <section
      aria-label={tr("AI blog grid")}
      className="w-full"
    >
      {safePosts.length === 0 ? (
        <div className="text-center text-gray-600 py-10">
          {tr("No AI blogs found.")}
        </div>
      ) : (
        <motion.div
          layout
          className="
            grid 
            grid-cols-1 
            md:grid-cols-2 
            gap-10 
            md:gap-8 
            xl:gap-12 
            items-start 
            justify-items-center
          "
        >
          <AnimatePresence mode="popLayout">
            {safePosts.slice(0, shown).map((post, idx) => (
              <motion.div
                key={post.id}
                layout
                initial={{ opacity: 0, y: 25 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                transition={{
                  delay: Math.min(idx * 0.05, 0.4),
                  duration: 0.45,
                  ease: "easeOut",
                }}
                className="w-full max-w-2xl sm:max-w-none"
              >
                <AIBlogCard {...post} eager={idx < 2} />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}
      {safePosts.length > shown && (
        <div className="mt-12 text-center">
          <button type="button" onClick={() => setShown((n) => n + 12)} className="inline-flex min-h-11 items-center rounded-lg border border-gray-200 bg-white px-6 font-mono text-sm text-gray-800 transition-colors hover:bg-sky-700 hover:text-white">
            {tr("Show more")}
          </button>
        </div>
      )}
    </section>
  );
}
