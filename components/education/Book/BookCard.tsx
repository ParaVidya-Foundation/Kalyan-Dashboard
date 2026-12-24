"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { useTr } from "@/lib/i18n";
import { PLACEHOLDER_IMAGE, fallbackTo } from "@/lib/image-fallback";

interface BookCardProps {
  image?: string;
  title: string;
  author: string;
  description?: string;
  /** The book's chat; the whole card then opens it. Leave out when the book can't be asked about. */
  chatHref?: string;
}

const BookCard: React.FC<BookCardProps> = ({
  image,
  title,
  author,
  description,
  chatHref,
}) => {
  const tr = useTr();
  return (
    <div
      className="relative mt-2 group flex flex-col items-center overflow-hidden hover:shadow-xl rounded-2xl transition-all duration-500 hover:-translate-y-2"
    >
      {/* Book Image */}
      <div className="relative w-full h-[200px] sm:h-[250px] md:h-[270px] overflow-hidden">
        <Image
          src={image || "/books/placeholder.webp"}
          alt={title}
          fill
          className="object-contain"
          sizes="(max-width: 1024px) 50vw, 33vw"
          priority={false}
          loading="lazy"
          placeholder="blur"
          blurDataURL="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMSIgaGVpZ2h0PSIxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9IiNmNWY1ZjUiLz48L3N2Zz4="
          onError={fallbackTo("/books/placeholder.webp", PLACEHOLDER_IMAGE)}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-orange-50/40 via-transparent to-transparent pointer-events-none" />
      </div>

      {/* Book Info */}
      <div className="flex flex-col items-center text-center w-full space-y-2 px-1 py-3 sm:p-4">
        <h3 className="text-base font-semibold sm:text-lg text-gray-800 group-hover:text-orange-600 transition-colors duration-300 leading-tight">
          {title}
        </h3>
        <p className="text-sm text-gray-500">{author}</p>
        {description && (
          <p className="text-xs text-gray-600 line-clamp-5 sm:line-clamp-3 max-w-xs">
            {description}
          </p>
        )}

        {/* Button */}
        {chatHref && (
          <Link
            href={chatHref}
            aria-label={`${tr("Ask AI")}: ${title}`}
            className="mt-2 inline-flex min-h-11 items-center rounded-full bg-gradient-to-tr from-blue-600 to-purple-600 px-6 text-sm font-semibold text-white shadow-md transition-colors after:absolute after:inset-0 after:rounded-2xl hover:from-blue-700 hover:to-purple-700 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-blue-500"
          >
            {tr("Ask AI")}
          </Link>
        )}
      </div>
    </div>
  );
};

export default BookCard;
