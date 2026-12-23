"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { m as motion } from "framer-motion";
import { Img } from "@/components/blogs/article-body";
import type { Picture } from "@/lib/blogs/types";
import { useTr } from "@/lib/i18n"

export interface AIBlogCardProps {
  id: string;
  title: string;
  image: string;
  imageAlt: string;
  href?: string;
  excerpt?: React.ReactNode;
  category?: string;
  /** As it is shown, and for machines (yyyy-mm-dd). */
  date?: string;
  iso?: string;
  /** The stored cover of a published article, instead of `image`. */
  cover?: Picture | null;
}

/** The picture of an article, filling its frame: a stored cover, a file of the site, or the title's first letter. */
export function AIBlogImage({ post, sizes, eager, className }: { post: Pick<AIBlogCardProps, "title" | "image" | "imageAlt" | "cover">; sizes: string; eager?: boolean; className?: string }) {
  if (post.cover) return <Img id={post.cover.id} size={post.cover} alt={post.imageAlt} sizes={sizes} eager={eager} className={`absolute inset-0 h-full w-full ${className ?? ""}`} />;
  if (!post.image) return <span aria-hidden className="absolute inset-0 grid place-items-center bg-gray-100 text-6xl font-semibold text-gray-400">{post.title.charAt(0)}</span>;
  return <Image src={post.image} alt={post.imageAlt} fill sizes={sizes} {...(eager ? { priority: true } : { loading: "lazy" as const })} className={className} />;
}

export default function AIBlogCard({
  title,
  image,
  imageAlt,
  href,
  category = "Insights",
  date,
  iso,
  cover,
  excerpt,
  eager,
}: AIBlogCardProps & { eager?: boolean }) {
  const tr = useTr()

  return (
    <motion.article
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{
        duration: 0.7,
        ease: [0.22, 1, 0.36, 1],
      }}
      whileHover={{ y: -8 }}
      className="group relative mx-auto flex w-full max-w-2xl flex-col gap-5 overflow-hidden bg-transparent font-mono transition-all duration-700"
      itemScope
      itemType="https://schema.org/BlogPosting"
    >
        {/* Image Section */}
        <Link
          href={href || "/research/blogs/BlogPage"}
          className="block relative w-full aspect-square overflow-hidden rounded-3xl"
          aria-label={tr("Read {title}", { title })}
        >
          <motion.div
            whileHover={{ scale: 1.03 }}
            transition={{
              duration: 0.9,
              ease: [0.19, 1, 0.22, 1],
            }}
            className="relative w-full h-full"
          >
            <AIBlogImage
              post={{ title, image, imageAlt, cover }}
              eager={eager}
              className="object-cover rounded-3xl transition-transform duration-[1600ms] ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-110"
              sizes="(max-width: 767px) 100vw, (max-width: 1023px) 50vw, (max-width: 1536px) 36vw, 540px"
            />
            {/* Soft gradient hover overlay */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent opacity-0 group-hover:opacity-50 transition-opacity duration-700 rounded-3xl" />
          </motion.div>
        </Link>

        {/* Text Section */}
        <div className="flex flex-col items-start text-left px-2 sm:px-0">
          {category && (
            <p className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.15em] text-gray-500 mb-2">
              {category}
            </p>
          )}

          <h3 className="w-full break-words text-2xl sm:text-3xl md:text-2xl xl:text-3xl font-semibold text-gray-900 leading-tight tracking-tight group-hover:text-gray-700 transition-colors">
            <Link
              href={href || "/research/blogs/BlogPage"}
              className="hover:underline underline-offset-[6px] decoration-gray-300"
            >
              {title}
            </Link>
          </h3>

          {date && (
            <time dateTime={iso ?? date} className="text-sm text-gray-500 mt-2">
              {date}
            </time>
          )}

          {excerpt && (
            <p className="mt-4 text-sm text-gray-600 leading-relaxed">
              {excerpt}
            </p>
          )}
        </div>

      </motion.article>
  );
}
