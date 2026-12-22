import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D24 Chaturvimshamsa Chart - Education & Learning | Kalyan Dashboard",
  description: "Explore your D24 Chaturvimshamsa Chart for analyzing education, learning abilities, knowledge acquisition, academic success, and intellectual pursuits.",
  keywords: "chaturvimshamsa chart, d24 chart, education, learning, knowledge, vedic astrology",
};

export default function D24ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D24 • Chaturvimshamsa Chart"
          subtitle="Education, Learning, and Knowledge. A divisional chart analyzing education, learning abilities, knowledge acquisition, academic success, and intellectual pursuits."
        />

        <ChartSwitcher division={24} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Education and academic pursuits</T></li>
            <li><T>Learning abilities and intelligence</T></li>
            <li><T>Knowledge acquisition and retention</T></li>
            <li><T>Academic success and achievements</T></li>
            <li><T>Intellectual pursuits and studies</T></li>
            <li><T>Higher education and specialization</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Chaturvimshamsa chart divides each sign into twenty-four equal parts. This chart is specifically designed to analyze education, learning abilities, and academic success.</T>
          </p>
          <p>
            <T>The 5th house represents education and learning, while Mercury and Jupiter are key planets. Strong benefics indicate excellent learning abilities, academic success, and intellectual pursuits. The chart reveals the type of education and learning style most suitable for the native.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Learning Abilities:</T></strong>{" "}<T>Natural intelligence and learning capacity</T></li>
            <li><strong><T>Academic Success:</T></strong>{" "}<T>Achievements and performance in studies</T></li>
            <li><strong><T>Education Type:</T></strong>{" "}<T>Most suitable fields of study</T></li>
            <li><strong><T>Knowledge Retention:</T></strong>{" "}<T>Ability to acquire and retain information</T></li>
            <li><strong><T>Intellectual Pursuits:</T></strong>{" "}<T>Interests and inclinations in learning</T></li>
            <li><strong><T>Higher Education:</T></strong>{" "}<T>Potential for advanced studies and specialization</T></li>
            <li><strong><T>Teaching Abilities:</T></strong>{" "}<T>Capacity to share knowledge and teach</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D24 Chaturvimshamsa chart is essential for:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Educational guidance and career choices</T></li>
            <li><T>Understanding learning abilities and styles</T></li>
            <li><T>Predicting academic success and achievements</T></li>
            <li><T>Choosing appropriate fields of study</T></li>
            <li><T>Timing educational pursuits and higher studies</T></li>
            <li><T>Assessing intellectual capabilities</T></li>
            <li><T>Understanding knowledge acquisition patterns</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Chaturvimshamsa (one-twenty-fourth division) is for analyzing education and learning (Vidya). The 5th house represents education, learning, and intelligence (Putra Bhava).</T>
          </p>
          <p>
            <T>Mercury represents learning abilities and education, while Jupiter represents higher education, wisdom, and teaching. When these planets are strong in the 5th house, the native excels in studies and academic pursuits. Vidya Yoga (education-giving combinations) indicate academic excellence.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong Mercury in 5th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates excellent learning abilities, quick grasp of knowledge, and academic success. Natural aptitude for studies and education. Success in communication-based fields and intellectual pursuits.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Jupiter-Mercury Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests higher education success, teaching abilities, and deep knowledge in specialized fields. Academic excellence and wisdom. Success in research, teaching, or knowledge-based professions.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Vidya Yoga Formation</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Special combinations indicating excellent education, academic achievements, and success in intellectual pursuits throughout life. Natural talent for learning and knowledge sharing.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
