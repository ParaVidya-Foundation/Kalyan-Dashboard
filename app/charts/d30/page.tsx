import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D30 Trimshamsa Chart - Evils & Problems | Kalyan Dashboard",
  description: "Explore your D30 Trimshamsa Chart for revealing hidden problems, evils, challenges, obstacles, and malefic influences that may cause difficulties in life.",
  keywords: "trimshamsa chart, d30 chart, problems, evils, obstacles, vedic astrology",
};

export default function D30ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D30 • Trimshamsa Chart"
          subtitle="Evils, Problems, and Challenges. A divisional chart revealing hidden problems, evils, challenges, obstacles, and malefic influences that may cause difficulties in life."
        />

        <ChartSwitcher division={30} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Hidden problems and challenges</T></li>
            <li><T>Evils and malefic influences</T></li>
            <li><T>Obstacles and difficulties</T></li>
            <li><T>Negative patterns and afflictions</T></li>
            <li><T>Health problems and diseases</T></li>
            <li><T>Accidents and misfortunes</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Trimshamsa chart divides each sign into thirty equal parts. This chart is specifically used to identify evils, problems, obstacles, and malefic influences in life.</T>
          </p>
          <p>
            <T>Malefic planets like Saturn, Mars, Rahu, and Ketu in unfavorable positions indicate problems and challenges. Strong malefic influences reveal areas of life prone to difficulties. Understanding this chart helps in taking preventive measures and remedies.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Hidden Challenges:</T></strong>{" "}<T>Problems that may not be immediately visible</T></li>
            <li><strong><T>Health Issues:</T></strong>{" "}<T>Potential diseases and health concerns</T></li>
            <li><strong><T>Obstacles:</T></strong>{" "}<T>Difficulties and challenges in various life areas</T></li>
            <li><strong><T>Negative Patterns:</T></strong>{" "}<T>Recurring problems and afflictions</T></li>
            <li><strong><T>Accidents:</T></strong>{" "}<T>Potential misfortunes and sudden problems</T></li>
            <li><strong><T>Caution Areas:</T></strong>{" "}<T>Life areas requiring extra care</T></li>
            <li><strong><T>Remedial Needs:</T></strong>{" "}<T>Areas where remedies may be beneficial</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D30 Trimshamsa chart is valuable for:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Identifying hidden problems and challenges</T></li>
            <li><T>Understanding health issues and preventive care</T></li>
            <li><T>Recognizing obstacles and difficulties</T></li>
            <li><T>Taking preventive measures and remedies</T></li>
            <li><T>Assessing malefic influences</T></li>
            <li><T>Understanding areas requiring caution</T></li>
            <li><T>Planning to overcome challenges</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Trimshamsa (one-thirtieth division) is for identifying evils and problems. The 6th house represents diseases and enemies, the 8th house represents accidents and longevity, and the 12th house represents losses.</T>
          </p>
          <p>
            <T>Malefic planets in these houses indicate challenges. Saturn represents delays and obstacles, Mars indicates accidents and injuries, while Rahu and Ketu show sudden problems. Understanding these influences helps in taking appropriate remedies and preventive measures.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Malefic Planets in 6th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates health problems, enemies, and obstacles in life. Need for preventive measures and health care. Challenges in competitive situations. Regular health checkups and care recommended.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>8th House Afflictions</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests sudden problems, accidents, or unexpected challenges. Need for caution and preventive measures. Understanding of longevity matters. Care during unfavorable planetary periods recommended.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Saturn-Mars Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>May indicate delays, obstacles, and challenges requiring patience and perseverance. Difficult situations that test strength and resolve. Remedies and spiritual practices can help mitigate challenges.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
