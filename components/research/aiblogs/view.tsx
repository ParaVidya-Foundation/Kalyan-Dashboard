"use client";

import React from "react";
import AIBlogGrid from "@/components/research/aiblogs/AIBlogGrid";
import AIBlogSidebar from "@/components/research/aiblogs/AIBlogSidebar";
import type { AIBlogCardProps } from "@/components/research/aiblogs/AIBlogCard";
import { ManageButton } from "@/components/research/aiblogs/manage-button";
import { WavyBackground } from "@/components/ui/bits/wavy-background";
import { useTr } from "@/lib/i18n"


/** Placeholders until there are enough articles of our own. */
const demoPosts: AIBlogCardProps[] = [
  {
    id: "ai-1",
    title: "AI in Astrology",
    image: "/Blogs/AIBlogs/AIASTRO.jpg",
    imageAlt: "AI in Astrology",
    href: "/research/aiblogs/AIBlogPage",
    date: "18 Nov 2025",
    iso: "2025-11-18",
    category: "Educational",
  },
  {
    id: "ai-2",
    title: "Detecting Palm Lines with OpenCV",
    image: "/Blogs/AIBlogs/Palm.jpg",
    imageAlt: "Detecting Palm Lines with OpenCV",
    href: "/research/aiblogs/AIBlogPage",
    date: "10 Nov 2025",
    iso: "2025-11-10",
    category: "Insights",
  },
  {
    id: "ai-3",
    title: "Drawing Vastu Maps with AI",
    image: "/Blogs/AIBlogs/Vastu.jpg",
    imageAlt: "Drawing Vastu Maps with AI",
    href: "/research/aiblogs/AIBlogPage",
    date: "5 Nov 2025",
    iso: "2025-11-05",
    category: "Studio",
  },
  {
    id: "ai-4",
    title: "Machine Learning in Astrology",
    image: "/Blogs/AIBlogs/MLP.jpg",
    imageAlt: "Machine Learning in Palmistry",
    href: "/research/aiblogs/AIBlogPage",
    date: "28 Oct 2025",
    iso: "2025-10-28",
    category: "Educational",
  },
];

const TOPICS = ["Insights", "Educational", "Studio", "Projects"];
// Outside the component: a new list each time would start the waves again.
const WAVES = ["#3b82f6", "#6366f1", "#9333ea"];

/** `posts`: what is published, newest first. The placeholders follow. */
export default function AIBlogsView({ posts }: { posts: AIBlogCardProps[] }) {
  const tr = useTr()
  const [active, setActive] = React.useState<string | undefined>();
  // An article page leads here with a topic in the address.
  React.useEffect(() => {
    const topic = new URLSearchParams(location.search).get("topic");
    if (topic && TOPICS.includes(topic)) setActive(topic);
  }, []);

  const filtered = React.useMemo(() => {
    const all = [...posts, ...demoPosts];
    return active ? all.filter((p) => (p.category || "").toLowerCase() === active.toLowerCase()) : all;
  }, [active, posts]);

  return (
    <section className="relative min-h-screen bg-white text-gray-900 overflow-x-clip">
      {/* Animated Hero Section */}
      <div className="relative isolate w-full overflow-hidden">
        <WavyBackground
          containerClassName="h-[clamp(23rem,60vh,30rem)] overflow-hidden pb-36"
          className="flex flex-col items-center justify-center px-6 text-center"
          backgroundFill="white"
          speed="fast"
          waveOpacity={0.15}
          blur={5}
          colors={WAVES}
        >
          <h1 className="text-4xl md:text-6xl lg:text-7xl font-extrabold text-black drop-shadow-lg">
            {tr("AI Blogs")}
          </h1>
          <p className="text-base md:text-lg mt-4 text-black/80 max-w-2xl mx-auto">
            {tr("Explore insights, experiments, and ideas blending AI with Vedic Astrology.")}
          </p>
          <ManageButton />
        </WavyBackground>
      </div>

      {/* Main Content: as wide as the header. Below lg the sidebar's cards join this grid (order-1, order-3). */}
      <div className="relative z-10 mx-auto max-w-[96rem] px-4 pb-12 pt-4 sm:px-6 lg:px-8 lg:pb-16 lg:pt-6">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-12 xl:gap-12">
          <div className="contents lg:col-span-3 lg:block">
            <AIBlogSidebar categories={TOPICS} activeCategory={active} onCategoryChange={setActive} />
          </div>

          {/* Blog Grid */}
          <section className="order-2 min-w-0 md:col-span-2 lg:col-span-9">
            <AIBlogGrid key={active ?? "all"} posts={filtered} />
          </section>
        </div>
      </div>
    </section>
  );
}
