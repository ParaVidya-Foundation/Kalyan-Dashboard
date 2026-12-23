"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { m as motion } from "framer-motion";
import { format } from "date-fns";
import { useTr } from "@/lib/i18n"

/* -------------------------------------------------------------
   CONFIG: ANIMATION + TYPOGRAPHY
------------------------------------------------------------- */

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.14,
      delayChildren: 0.25,
    },
  },
};

const item = {
  hidden: { opacity: 0, y: 22 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.55, ease: "easeOut" },
  },
};

const mono =
  "font-[family:'Geist_Mono','SFMono-Regular','Menlo','Roboto_Mono',monospace]";
const body =
  "font-[family:-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,sans-serif]";

export interface AIBlogPostData {
  id: string;
  title: string;
  image: string;
  imageAlt: string;
  date: Date | string;
  author?: string;
  category?: string;
  excerpt?: string;
  readingTime?: string;
  content: {
    heroImage: string;
    heroImageAlt: string;
    sections: Array<{ heading: string; paragraphs: string[] }>;
  };
}

interface LayoutProps {
  post: Pick<AIBlogPostData, "title" | "date" | "author" | "readingTime"> & { subtitle?: string; content?: AIBlogPostData["content"] };
  /** A published article brings its own picture and text; `post.content` is for the placeholders. */
  hero?: React.ReactNode;
  children?: React.ReactNode;
  /** In the editor: without the way back to the list. */
  preview?: boolean;
}

/* -------------------------------------------------------------
   COMPONENT
------------------------------------------------------------- */

export default function AIBlogLayout({ post, hero, children, preview }: LayoutProps) {
  const tr = useTr()
  const formattedDate =
    typeof post.date === "string"
      ? post.date
      : format(new Date(post.date), "MMMM d, yyyy");

  const readingTime = post.readingTime || "8 min read";

  return (
    <>
      <div className="min-h-screen bg-white text-black selection:bg-black selection:text-white">

        {/* BREADCRUMB — Thin, techy, discreet */}
        {!preview && <motion.nav
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="pt-4 pb-4 sm:px-6 lg:pt-12 max-w-4xl mx-auto"
        >
          <ol
            className={`${mono} flex items-center space-x-3 text-[0.62rem] tracking-[0.28em] text-gray-500 uppercase`}
          >
            <li><Link href="/" className="hover:text-black/90">{tr("Home")}</Link></li>
            <li>›</li>
            <li className="whitespace-nowrap"><Link href="/research/aiblogs" className="hover:text-black/90">{tr("AI Blogs")}</Link></li>
            <li>›</li>
            <li className="min-w-0 truncate">{post.title}</li>
          </ol>
        </motion.nav>}

        {/* TITLE BLOCK */}
        <section className="pt-4 pb-10 sm:px-6 lg:pt-8 lg:pb-14">
          <div className="max-w-4xl mx-auto">

            {/* Main Title */}
            <motion.h1
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7 }}
              className={`${mono} 
                break-words
                text-[2rem] md:text-[2.6rem] lg:text-[3rem]
                leading-[1.15]
                tracking-tight 
                font-medium
                text-center md:text-left`}
            >
              {post.title}
            </motion.h1>

            {post.subtitle && <p className={`${body} mt-4 text-lg leading-relaxed text-gray-600 text-center md:text-left`}>{post.subtitle}</p>}

            {/* Meta Info */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.65 }}
              className={`${body} mt-5 flex flex-wrap gap-3 text-gray-600 text-sm md:text-[0.95rem] justify-center md:justify-start`}
            >
              {post.author && (
                <span className="text-black">{post.author}</span>
              )}
              {formattedDate && <><span>•</span><span>{formattedDate}</span></>}
              <span>•</span>
              <span>{readingTime}</span>
            </motion.div>
          </div>
        </section>

        {/* HERO IMAGE — Square, clean, premium */}
        {(hero || post.content) && <motion.div
          initial={{ opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, ease: "easeOut" }}
          className="
            relative 
            mx-auto 
            w-full max-w-3xl 
            aspect-square 
            overflow-hidden 
            rounded-[28px]
            shadow-[0_12px_60px_-20px_rgba(0,0,0,0.12)]
          "
        >
          {hero || (post.content && <Image
            src={post.content.heroImage}
            alt={post.content.heroImageAlt}
            fill
            priority
            sizes="(min-width: 1024px) 48rem, 100vw"
            className="object-cover scale-[1.02]"
          />)}

          {/* Glass Film */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-transparent pointer-events-none" />
        </motion.div>}

        {/* ARTICLE CONTENT */}
        <motion.article
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: children ? "0px" : "-200px" }}
          className="py-12 sm:px-6 sm:py-24 max-w-3xl mx-auto"
        >
          {children && <motion.div variants={item as any}>{children}</motion.div>}
          {post.content?.sections.map((section, i) => (
            <motion.section key={i} variants={item as any} className="mb-24">

              <h2
                className={`${mono} 
                  text-[1.65rem] md:text-[2rem] 
                  tracking-tight 
                  font-medium 
                  mb-8`}
              >
                {section.heading}
              </h2>

              {section.paragraphs.map((p, j) => (
                <p
                  key={j}
                  className={`${body} 
                    text-[1.03rem] md:text-[1.15rem] 
                    leading-[1.75] 
                    text-[#1d1d1f]
                    mb-6`}
                >
                  {p}
                </p>
              ))}
            </motion.section>
          ))}
        </motion.article>
      </div>
    </>
  );
}
