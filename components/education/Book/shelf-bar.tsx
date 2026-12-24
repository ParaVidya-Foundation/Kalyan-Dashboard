"use client";

import type { RefObject } from "react";
import { BookMarked, Compass, Hash, LayoutGrid, Leaf, ScrollText, Sparkles, type LucideIcon } from "lucide-react";
import { SHELVES, type Shelf } from "@/lib/books/catalog";
import { useTr } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ICONS: Record<Shelf, LucideIcon> = { Astrology: Sparkles, Vastu: Compass, Scriptures: ScrollText, "Lal Kitab": BookMarked, Numerology: Hash, Ayurveda: Leaf };

type Props = { barRef: RefObject<HTMLDivElement | null>; shelf: Shelf | null; onChange: (shelf: Shelf | null) => void; count: (shelf: Shelf | null) => number };

/** The tags. They stay under the header while the list scrolls, and slide sideways where they don't fit. */
export function ShelfBar({ barRef, shelf, onChange, count }: Props) {
  const tr = useTr();
  return (
    <div ref={barRef} className="sticky top-14 z-30 mt-6 scroll-mt-14 border-b border-white/60 bg-white/60 shadow-sm backdrop-blur-2xl backdrop-saturate-150 md:top-16 md:scroll-mt-16">
      <div role="group" aria-label={tr("Categories")} className="scrollbar-hide mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 lg:justify-center">
        {[null, ...SHELVES].map((s) => {
          const on = shelf === s;
          const Icon = s ? ICONS[s] : LayoutGrid;
          const n = count(s);
          return (
            <button
              key={s ?? "all"}
              type="button"
              aria-pressed={on}
              onClick={(e) => {
                onChange(s);
                e.currentTarget.scrollIntoView({ block: "nearest", inline: "center" });
              }}
              className={cn(
                "inline-flex min-h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 sm:px-4",
                on ? "border-blue-700 text-blue-800" : "border-transparent text-gray-800 hover:text-black",
                !n && !on && "text-gray-600",
              )}
            >
              <Icon aria-hidden className="size-4" />
              {tr(s ?? "All")}
              <span className={cn("rounded-full px-2 text-xs leading-5", on ? "bg-blue-100 text-blue-700" : "bg-white/70 text-gray-800")}>{n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
