import type { Metadata } from "next";
import TestSection from "@/components/education/test/testsection";
import SubjectCard from "@/components/education/test/SubjectCard";
import TestHero from "@/components/education/test/TestHero";
import { ProgressDashboard } from "@/components/education/progress/progress-dashboard";
import { pageMetadata } from "@/lib/seo";
import { loadProgress } from "@/lib/server/education/progress";
import { getSessionUser } from "@/lib/server/session";

export const metadata: Metadata = pageMetadata({
  title: "Vedic Astrology Test: Check Your Jyotish Knowledge",
  description: "Test your knowledge of Vedic astrology by subject, from signs, planets and houses to dashas and nakshatras, and see what to study next.",
  path: "/education/test",
  image: "education",
});

export const dynamic = "force-dynamic";

/** Your progress when signed in; the introduction for everyone else, and while progress can't be read. */
export default async function TestPage() {
  const user = await getSessionUser().catch(() => null);
  const progress = user?.status === "active" ? await loadProgress() : null;
  if (progress) return <ProgressDashboard progress={progress} />;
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
