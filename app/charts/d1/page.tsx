import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D1 Lagna Chart - Birth Chart | Kalyan Dashboard",
  description: "Explore your D1 Lagna Chart, the primary birth chart representing your complete personality, life path, and karmic blueprint. Foundation of all Vedic astrological analysis.",
  keywords: "lagna chart, birth chart, d1 chart, vedic astrology, horoscope, kundli",
};

export default function D1ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D1 • Lagna Chart"
          subtitle="The primary birth chart representing your complete personality, life path, and karmic blueprint. This is the foundation of all astrological analysis in Vedic astrology."
        />

        <ChartSwitcher division={1} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Complete personality structure and inherent character traits</T></li>
            <li><T>Physical appearance, constitution, and health patterns</T></li>
            <li><T>All twelve houses of life—career, relationships, health, spirituality, finances</T></li>
            <li><T>Planetary positions and their influences on your life</T></li>
            <li><T>Karmic blueprint and life purpose</T></li>
            <li><T>Overall life direction, potential, and destiny</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Lagna (Ascendant) chart is read counter-clockwise starting from the 1st house (top center). Each house represents different aspects of life, and planets placed in these houses reveal their influence on those specific areas. The sign on the Ascendant determines your rising sign and overall approach to life.</T>
          </p>
          <p className="mb-4">
            <T>Strong planets in angular houses (1, 4, 7, 10) have more power and influence. Planets in specific signs show their nature and expression. The 1st house represents self and personality, the 7th represents partnerships and marriage, the 10th represents career and reputation, and so on through all twelve houses.</T>
          </p>
          <p>
            <T>Astrologers analyze planetary aspects, conjunctions, and house lordships to understand the complete picture of your life patterns, strengths, and challenges.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Core Personality:</T></strong>{" "}<T>Your fundamental nature, behavior patterns, and how others perceive you</T></li>
            <li><strong><T>Physical Traits:</T></strong>{" "}<T>Appearance, health predispositions, and constitutional strengths</T></li>
            <li><strong><T>Career Path:</T></strong>{" "}<T>Professional inclinations, success patterns, and reputation</T></li>
            <li><strong><T>Relationships:</T></strong>{" "}<T>Marriage compatibility, partnership patterns, and social connections</T></li>
            <li><strong><T>{"Wealth & Finances:"}</T></strong>{" "}<T>Earning potential, financial patterns, and material prosperity</T></li>
            <li><strong><T>Spirituality:</T></strong>{" "}<T>Inner wisdom, spiritual inclinations, and karmic evolution</T></li>
            <li><strong><T>Life Challenges:</T></strong>{" "}<T>Obstacles, lessons, and areas requiring attention</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>{"The D1 chart is the primary reference for all astrological analysis and predictions. It's essential for:"}</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Understanding your complete personality and life purpose</T></li>
            <li><T>Predicting major life events through Dasha (planetary period) analysis</T></li>
            <li><T>Determining compatibility in relationships and matchmaking (Kundli Milan)</T></li>
            <li><T>Career guidance and professional decision-making</T></li>
            <li><T>Health analysis and preventive measures</T></li>
            <li><T>Timing important life decisions and major changes</T></li>
            <li><T>Understanding karmic patterns and spiritual growth opportunities</T></li>
            <li><T>Daily horoscope predictions and transit influences</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical Vedic texts like</T>{" "}<em><T>Brihat Parashara Hora Shastra</T></em>{" "}<T>and</T>{" "}<em><T>Jaimini Sutras</T></em><T>{", the Lagna (Ascendant) is considered the most important point in the birth chart. It represents the soul's entry point into this lifetime."}</T>
          </p>
          <p>
            <T>{"The Lagna Lord (ruler of the Ascendant sign) plays a crucial role in determining the overall strength and quality of life. The placement and condition of the Lagna Lord reveals the native's physical vitality, mental strength, and life span. Classical texts emphasize that a strong Lagna and Lagna Lord indicate a successful and fulfilled life."}</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong 10th House with Benefics</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Planets in the 10th house indicate a strong career focus, public recognition, and professional success. The nature of planets shows career type—Jupiter suggests teaching or advisory roles, while Sun indicates leadership positions. This placement often brings authority, respect, and material prosperity through professional achievements.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>7th House Relationships</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>The 7th house reveals marriage, partnerships, and business relationships. Strong benefics like Venus and Jupiter here indicate harmonious partnerships, loving spouse, and successful business collaborations. Malefic influences may show challenges in relationships requiring understanding and remedies.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Lagna Strength</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>{"A strong Lagna with benefic influences in the 1st house indicates good health, confidence, positive life outlook, and strong physical constitution. The Lagna Lord's placement and aspects determine the overall quality of life and ability to overcome challenges."}</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
