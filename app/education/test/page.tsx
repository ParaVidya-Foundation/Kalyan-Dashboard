import type { Metadata } from "next";
import TestSection from "@/components/education/test/testsection";
import SubjectCard from "@/components/education/test/SubjectCard";
import TestHero from "@/components/education/test/TestHero";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Vedic Astrology Test: Check Your Jyotish Knowledge",
  description: "Test your knowledge of Vedic astrology by subject, from signs, planets and houses to dashas and nakshatras, and see what to study next.",
  path: "/education/test",
  image: "education",
});

export default function TestPage() {
  return (
    <>
      <section
        className="relative flex flex-col items-center justify-center min-h-screen overflow-hidden 
                 bg-gradient-to-br from-[#fafafa] via-[#f6f6ff] to-[#fff] text-black font-[Inter]"
      >
        <TestHero />
        <SubjectCard />
      </section>
      <div className="flex justify-center relative w-full">
        <TestSection />
      </div>
    </>
  );
}
