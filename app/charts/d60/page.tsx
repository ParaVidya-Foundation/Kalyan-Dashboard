import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D60 Shashtiamsa Chart - Ultimate Refinement | Kalyan Dashboard",
  description: "Explore your D60 Shashtiamsa Chart, the most detailed divisional chart providing the finest level of analysis for precise predictions and comprehensive understanding.",
  keywords: "shashtiamsa chart, d60 chart, detailed analysis, vedic astrology, precision",
};

export default function D60ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D60 • Shashtiamsa Chart"
          subtitle="Ultimate Refinement and Precision. The most detailed divisional chart, providing the finest level of analysis for precise predictions and comprehensive understanding of all life aspects."
        />

        <ChartSwitcher division={60} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Ultimate refinement and precision in analysis</T></li>
            <li><T>Most detailed planetary positions</T></li>
            <li><T>Comprehensive understanding of all life aspects</T></li>
            <li><T>Fine-tuned predictions and timing</T></li>
            <li><T>Subtle influences and nuances</T></li>
            <li><T>Complete astrological picture</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Shashtiamsa chart divides each sign into sixty equal parts of 0.5 degrees each. This is the most detailed divisional chart, providing the finest level of astrological analysis.</T>
          </p>
          <p>
            <T>{"This chart reveals subtle influences that may not be visible in other divisional charts. It's used by advanced astrologers for precise predictions and comprehensive understanding. Every planetary position is analyzed with utmost precision, revealing the complete astrological picture."}</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Precise Influences:</T></strong>{" "}<T>Most accurate planetary influences and effects</T></li>
            <li><strong><T>Complete Picture:</T></strong>{" "}<T>Comprehensive understanding of all life aspects</T></li>
            <li><strong><T>Subtle Nuances:</T></strong>{" "}<T>Hidden patterns and influences</T></li>
            <li><strong><T>Exact Timing:</T></strong>{" "}<T>Precise timing of events and influences</T></li>
            <li><strong><T>Advanced Combinations:</T></strong>{" "}<T>Complex yogas and patterns</T></li>
            <li><strong><T>Comprehensive Analysis:</T></strong>{" "}<T>Complete life analysis with finest detail</T></li>
            <li><strong><T>Ultimate Understanding:</T></strong>{" "}<T>Highest level of astrological insight</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D60 Shashtiamsa chart is essential for:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Most precise and detailed astrological analysis</T></li>
            <li><T>Understanding subtle influences and nuances</T></li>
            <li><T>Exact timing predictions for important events</T></li>
            <li><T>Comprehensive understanding of all life aspects</T></li>
            <li><T>Advanced astrological research and study</T></li>
            <li><T>Resolving complex astrological questions</T></li>
            <li><T>Achieving the highest level of astrological insight</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Shashtiamsa (one-sixtieth division) is the most detailed divisional chart used by master astrologers. It provides precision up to 0.5 degrees for each planetary position.</T>
          </p>
          <p>
            <T>This chart is used for resolving complex astrological questions and making the most accurate predictions. Classical texts emphasize that only experienced astrologers should interpret this chart, as it requires deep knowledge and understanding of Vedic astrology principles.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Precise Planetary Positions</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>{"Every planet's position is analyzed with 0.5-degree precision, revealing subtle influences and exact timing of events. Most accurate predictions possible through this level of detail."}</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Complete Life Picture</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Comprehensive analysis of all life aspects with finest detail. Reveals complete astrological blueprint including all subtle influences that may not be visible in other charts.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Advanced Yogas and Combinations</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Reveals complex yogas and combinations that may not be visible in other charts. Provides ultimate level of astrological understanding for precise predictions and comprehensive analysis.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
