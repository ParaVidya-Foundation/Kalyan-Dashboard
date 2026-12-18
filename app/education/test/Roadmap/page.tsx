import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Roadmap from "@/components/education/test/Roadmap";

export const metadata: Metadata = pageMetadata({
  title: "Vedic Astrology Roadmap: 16 Steps to Learn Jyotish",
  description: "A step-by-step roadmap for learning Vedic astrology, from signs, planets and houses to divisional charts, nakshatras, dashas, transits and remedies.",
  path: "/education/test/Roadmap",
  image: "education",
});

export default function RoadmapPage() {
  return (
    <div className="flex justify-center relative w-full">
      <Roadmap />
    </div>
  );
}
