import type { Metadata } from "next";
import Quiz from "@/components/education/test/Quiz";

/** Ten questions shown one at a time: useful to a learner, too little text to be a search result. */
export const metadata: Metadata = {
  title: "Vedic Astrology Quiz",
  description: "Ten multiple-choice questions on the fundamentals of Vedic astrology.",
  robots: { index: false, follow: true },
};

export default function TopicPage() {
  return (
    <div className="flex justify-center relative w-full">
      <Quiz />
    </div>
  );
}
