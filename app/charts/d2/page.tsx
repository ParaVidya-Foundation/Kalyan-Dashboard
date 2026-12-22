import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D2 Hora Chart - Wealth & Finances | Kalyan Dashboard",
  description: "Explore your D2 Hora Chart for wealth analysis, financial prosperity, material possessions, and monetary patterns. Discover your wealth potential through Vedic astrology.",
  keywords: "hora chart, d2 chart, wealth chart, finances, prosperity, vedic astrology",
};

export default function D2ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D2 • Hora Chart"
          subtitle="Wealth, Finances, and Material Prosperity. A divisional chart specifically analyzing wealth accumulation patterns, financial prosperity, and material possessions in life."
        />

        <ChartSwitcher division={2} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Wealth accumulation patterns and financial prosperity</T></li>
            <li><T>Material possessions and asset accumulation</T></li>
            <li><T>Income sources and earning potential</T></li>
            <li><T>Financial stability and monetary security</T></li>
            <li><T>Spending patterns and financial management</T></li>
            <li><T>Investment success and business profits</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>{"The Hora chart divides each sign into two equal parts of 15 degrees each, representing the Sun's hora (daytime) and Moon's hora (nighttime). This chart reveals how wealth flows through different periods and which planetary influences govern financial matters."}</T>
          </p>
          <p>
            <T>Strong benefics like Jupiter and Venus in favorable positions indicate wealth, while malefic influences may show financial challenges. The 2nd house (accumulated wealth) and 11th house (gains and income) are particularly important for wealth analysis in this chart.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Wealth Potential:</T></strong>{" "}<T>Natural ability to attract and retain wealth</T></li>
            <li><strong><T>Income Sources:</T></strong>{" "}<T>Preferred methods of earning and multiple income streams</T></li>
            <li><strong><T>Financial Habits:</T></strong>{" "}<T>Relationship with money and material possessions</T></li>
            <li><strong><T>Investment Patterns:</T></strong>{" "}<T>Financial decision-making and investment inclinations</T></li>
            <li><strong><T>Financial Cycles:</T></strong>{" "}<T>Periods of financial growth or challenges</T></li>
            <li><strong><T>Business Acumen:</T></strong>{" "}<T>Ability to generate profits and manage finances</T></li>
            <li><strong><T>Generosity:</T></strong>{" "}<T>Ability to share wealth and charitable inclinations</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D2 Hora chart is crucial for understanding financial matters:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Analyzing wealth potential and financial prospects</T></li>
            <li><T>Timing major financial investments or business ventures</T></li>
            <li><T>Understanding spending patterns and financial management</T></li>
            <li><T>Predicting periods of financial growth or challenges</T></li>
            <li><T>Career choices related to financial gain</T></li>
            <li><T>Planning for long-term financial security</T></li>
            <li><T>Understanding inherited wealth and family assets</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>Classical texts like</T>{" "}<em><T>Brihat Parashara Hora Shastra</T></em>{" "}<T>emphasize that Hora (hour) division is essential for understanding wealth and material prosperity. The Sun governs wealth during daytime births, while the Moon governs wealth for nighttime births.</T>
          </p>
          <p>
            <T>The 2nd house is the primary house of wealth (Dhana Bhava), and the 11th house represents gains (Labha Bhava). When these houses are strong with benefic planets, especially Jupiter and Venus, the native enjoys prosperity and financial stability throughout life.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong Jupiter in 2nd House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates steady wealth accumulation, inherited wealth, and financial wisdom. Natural ability to preserve and grow assets. Financial gains through knowledge, teaching, or advisory roles. Strong family wealth and prosperity.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Venus in 11th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests gains through business, partnerships, or creative endeavors. Financial fulfillment through relationships and luxury items. Wealth from arts, beauty industry, or luxury goods business.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Dhana Yoga Formation</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Special planetary combinations indicating significant wealth potential, especially during favorable Dasha periods. Multiple income sources and financial stability throughout life.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
