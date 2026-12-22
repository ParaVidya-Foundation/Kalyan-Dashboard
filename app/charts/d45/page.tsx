import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D45 Akshavedamsa Chart - Character & Nature | Kalyan Dashboard",
  description: "Explore your D45 Akshavedamsa Chart for analyzing deep character traits, inner nature, behavioral patterns, and fundamental personality characteristics.",
  keywords: "akshavedamsa chart, d45 chart, character, nature, personality, vedic astrology",
};

export default function D45ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D45 • Akshavedamsa Chart"
          subtitle="Character, Nature, and Inner Self. A divisional chart analyzing deep character traits, inner nature, behavioral patterns, and fundamental personality characteristics."
        />

        <ChartSwitcher division={45} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Deep character traits and nature</T></li>
            <li><T>Inner personality and behavioral patterns</T></li>
            <li><T>Fundamental characteristics</T></li>
            <li><T>True nature beneath the surface</T></li>
            <li><T>Innate qualities and tendencies</T></li>
            <li><T>Core personality structure</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Akshavedamsa chart divides each sign into forty-five equal parts. This chart reveals the deepest character traits and fundamental nature of an individual.</T>
          </p>
          <p>
            <T>The Lagna and planets in this chart show the true inner nature. Benefic influences reveal positive character traits, while malefic influences may show challenging aspects. This chart helps understand why people behave in certain ways at their core level.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Core Character:</T></strong>{" "}<T>Fundamental nature and personality traits</T></li>
            <li><strong><T>Inner Self:</T></strong>{" "}<T>True nature beneath external appearances</T></li>
            <li><strong><T>Behavioral Patterns:</T></strong>{" "}<T>Inherent tendencies and patterns</T></li>
            <li><strong><T>Fundamental Traits:</T></strong>{" "}<T>Essential characteristics that define you</T></li>
            <li><strong><T>Core Values:</T></strong>{" "}<T>Deep-seated principles and beliefs</T></li>
            <li><strong><T>Innate Qualities:</T></strong>{" "}<T>Natural inclinations and tendencies</T></li>
            <li><strong><T>True Nature:</T></strong>{" "}<T>Authentic self beyond social masks</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D45 Akshavedamsa chart is valuable for:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Understanding deep character traits and inner nature</T></li>
            <li><T>Recognizing behavioral patterns and tendencies</T></li>
            <li><T>Understanding fundamental personality</T></li>
            <li><T>Self-awareness and personal growth</T></li>
            <li><T>Understanding true motivations</T></li>
            <li><T>Recognizing core values and principles</T></li>
            <li><T>Personal development and transformation</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Akshavedamsa (one-forty-fifth division) reveals the deepest character and nature. The Lagna represents the core personality, while planets show their influence on character.</T>
          </p>
          <p>
            <T>Strong benefics like Jupiter and Venus indicate noble character and positive traits. The Moon shows emotional nature, while the Sun reveals ego and identity. Understanding this chart helps in self-awareness and personal growth.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong Lagna with Benefics</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates noble character, integrity, and positive personality traits. Core nature is balanced, ethical, and well-disposed toward others. Natural leadership and trustworthy nature.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Moon in Favorable Position</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests emotional stability, caring nature, and intuitive understanding. Inner feelings are positive and well-balanced. Natural empathy and emotional intelligence.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Sun-Jupiter Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates leadership qualities, wisdom, and ethical character. Core nature is responsible, principled, and noble. Strong sense of duty and righteousness.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
