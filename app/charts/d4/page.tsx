import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D4 Chaturthamsa Chart - Fortune & Property | Kalyan Dashboard",
  description: "Explore your D4 Chaturthamsa Chart for analyzing fortune, immovable property, assets, happiness, mother, and overall prosperity in life.",
  keywords: "chaturthamsa chart, d4 chart, fortune, property, real estate, mother, vedic astrology",
};

export default function D4ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D4 • Chaturthamsa Chart"
          subtitle="Fortune, Property, and Happiness. A divisional chart analyzing fortune, immovable property, assets, happiness, mother, and overall prosperity."
        />

        <ChartSwitcher division={4} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Fortune and overall prosperity</T></li>
            <li><T>Immovable property and real estate</T></li>
            <li><T>Relationship with mother and maternal family</T></li>
            <li><T>Happiness and contentment in life</T></li>
            <li><T>Fixed assets and property inheritance</T></li>
            <li><T>Material comforts and luxury</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Chaturthamsa chart divides each sign into four equal parts of 7.5 degrees each. This chart is particularly important for understanding fortune, property matters, and relationship with mother.</T>
          </p>
          <p>
            <T>The 4th house in this chart reveals property, happiness, and maternal relationships. Strong benefics here indicate good fortune, property ownership, and harmonious relationship with mother. Venus and Jupiter are particularly significant for fortune and prosperity.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Property Matters:</T></strong>{" "}<T>Ability to acquire and maintain immovable property</T></li>
            <li><strong><T>Maternal Relationship:</T></strong>{" "}<T>Connection with mother and maternal family</T></li>
            <li><strong><T>Fortune Level:</T></strong>{" "}<T>Overall prosperity and good fortune</T></li>
            <li><strong><T>Happiness:</T></strong>{" "}<T>Contentment and satisfaction in domestic life</T></li>
            <li><strong><T>Inherited Assets:</T></strong>{" "}<T>Property and assets received through inheritance</T></li>
            <li><strong><T>Material Comforts:</T></strong>{" "}<T>Luxury and comfort in life</T></li>
            <li><strong><T>Home Environment:</T></strong>{" "}<T>Emotional satisfaction and domestic harmony</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D4 Chaturthamsa chart is essential for:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Property investments and real estate decisions</T></li>
            <li><T>Understanding relationship with mother</T></li>
            <li><T>Assessing overall fortune and prosperity</T></li>
            <li><T>Predicting property inheritance matters</T></li>
            <li><T>Understanding happiness and contentment levels</T></li>
            <li><T>Timing property-related transactions</T></li>
            <li><T>Analyzing material comforts and luxury</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Chaturthamsa (one-fourth division) is crucial for analyzing property (Sukha Bhava - 4th house). The 4th house represents mother, property, happiness, and home.</T>
          </p>
          <p>
            <T>The Moon is the natural significator of mother, while Venus represents happiness and material comforts. Jupiter brings fortune and prosperity. When these planets are strong in the 4th house, the native enjoys property ownership, good relationship with mother, and domestic happiness.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong 4th House with Benefics</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates property ownership, inherited assets, and harmonious relationship with mother. Good fortune and material comforts throughout life. Strong emotional bond with home and family.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Moon in 4th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests strong emotional bond with mother, emotional happiness, and property gains through maternal side of family. Deep connection with home and domestic life.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Venus-Jupiter Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Excellent for property matters, fortune, and material prosperity. Indicates luxury and comfort in life. Strong support from maternal family and inheritance of valuable assets.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
