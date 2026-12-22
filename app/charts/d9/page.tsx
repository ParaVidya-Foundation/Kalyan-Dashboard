import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D9 Navamsa Chart - Marriage, Dharma, Life Path | Kalyan Dashboard",
  description: "Explore your D9 Navamsa Chart, the most important divisional chart after D1. Reveals spouse nature, marriage quality, dharma, spiritual growth, and karmic refinement.",
  keywords: "navamsa chart, d9 chart, marriage chart, spouse, dharma, vedic astrology, kundli",
};

export default function D9ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D9 • Navamsa Chart"
          subtitle="Marriage, Dharma, and Spiritual Maturity. The most important divisional chart after D1, revealing spouse nature, marriage quality, dharma, spiritual growth, and karmic refinement."
        />

        <ChartSwitcher division={9} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Marriage and spouse characteristics</T></li>
            <li><T>Dharma and spiritual path</T></li>
            <li><T>Karmic refinement and inner nature</T></li>
            <li><T>Quality of married life</T></li>
            <li><T>Spiritual evolution and purity</T></li>
            <li><T>Deeper personality traits</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>{"The Navamsa chart divides each sign into nine equal parts of 3.33 degrees each. This is considered the most important divisional chart and is often called the \"spouse chart\" or \"dharma chart.\""}</T>
          </p>
          <p>
            <T>The 7th house reveals spouse characteristics, while the Lagna shows refined personality. Planets in Navamsa show their deeper expression. Strong benefics indicate harmonious marriage and spiritual growth. The Navamsa Lagna often becomes more significant after marriage, showing the refined personality that emerges through partnership.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Spouse Nature:</T></strong>{" "}<T>Characteristics, qualities, and nature of life partner</T></li>
            <li><strong><T>Marriage Quality:</T></strong>{" "}<T>Harmony, compatibility, and fulfillment in marriage</T></li>
            <li><strong><T>Dharma:</T></strong>{" "}<T>Spiritual path, righteousness, and life purpose</T></li>
            <li><strong><T>Karmic Refinement:</T></strong>{" "}<T>Inner purity and spiritual evolution</T></li>
            <li><strong><T>Refined Personality:</T></strong>{" "}<T>Deeper traits revealed after marriage</T></li>
            <li><strong><T>Spiritual Growth:</T></strong>{" "}<T>Evolution through partnership and dharma</T></li>
            <li><strong><T>Life After Marriage:</T></strong>{" "}<T>How life transforms through partnership</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D9 Navamsa chart is crucial for:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Marriage compatibility and matchmaking (Kundli Milan)</T></li>
            <li><T>Understanding spouse characteristics</T></li>
            <li><T>Predicting marriage timing</T></li>
            <li><T>Assessing dharma and spiritual path</T></li>
            <li><T>Understanding karmic refinement</T></li>
            <li><T>Analyzing life after marriage</T></li>
            <li><T>Spiritual growth and evolution</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to</T>{" "}<em><T>Brihat Parashara Hora Shastra</T></em><T>{", Navamsa is the most important divisional chart after the Lagna chart. It's called \"Navamsa\" meaning one-ninth division and is essential for analyzing marriage and dharma."}</T>
          </p>
          <p>
            <T>Venus is the natural significator of marriage and spouse. When Venus is strong in Navamsa, marriage is harmonious. The Navamsa Lagna becomes significant after marriage, and planets in exaltation in Navamsa show their highest expression. Classical texts emphasize that a strong Navamsa indicates spiritual growth and dharmic maturity.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong Venus in 7th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates harmonious marriage, beautiful and loving spouse, and fulfillment in partnerships. Marriage brings happiness, prosperity, and emotional satisfaction. Strong romantic connection and mutual understanding.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Jupiter in Navamsa Lagna</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests strong dharma, spiritual growth after marriage, and refined character. Marriage becomes a path to spiritual evolution. Wisdom, righteousness, and dharmic fulfillment through partnership.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Exalted Planets in Navamsa</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Planets in exaltation show their highest expression. Indicates peak potential and spiritual refinement in those areas of life. Excellent for marriage, dharma, and spiritual evolution.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
