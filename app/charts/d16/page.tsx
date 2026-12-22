import { Metadata } from "next";
import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D16 Kalamsa Chart - Spiritual Path | Kalyan Dashboard",
  description: "Explore your D16 Kalamsa Chart for analyzing spirituality, meditation, inner peace, spiritual practices, and connection with higher consciousness.",
  keywords: "kalamsa chart, d16 chart, spirituality, meditation, vedic astrology",
};

export default function D16ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D16 • Kalamsa Chart"
          subtitle="Spiritual Path and Inner Peace. A divisional chart focusing on spirituality, meditation, inner peace, spiritual practices, and connection with higher consciousness."
        />

        <ChartSwitcher division={16} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Spiritual inclination and practices</T></li>
            <li><T>Meditation and inner peace</T></li>
            <li><T>Connection with higher consciousness</T></li>
            <li><T>Spiritual evolution and growth</T></li>
            <li><T>Religious and philosophical pursuits</T></li>
            <li><T>Inner transformation and awakening</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>{"The Kalamsa chart divides each sign into sixteen equal parts. This chart reveals spiritual inclinations, meditation abilities, and connection with the divine."}</T>
          </p>
          <p>
            <T>{"Strong benefics, especially Jupiter and Moon, indicate spiritual growth and meditation abilities. The 9th house (Dharma) and 12th house (Moksha - liberation) are significant for spirituality. Planets in favorable positions show natural inclination toward spiritual practices and inner peace."}</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Spiritual Inclination:</T></strong>{" "}<T>Natural tendency toward spiritual practices</T></li>
            <li><strong><T>Meditation Abilities:</T></strong>{" "}<T>Capacity for meditation and contemplation</T></li>
            <li><strong><T>Guru Connection:</T></strong>{" "}<T>Relationship with spiritual teachers and guides</T></li>
            <li><strong><T>Inner Peace:</T></strong>{" "}<T>Tranquility and emotional stability</T></li>
            <li><strong><T>Religious Pursuits:</T></strong>{" "}<T>Interest in religious and philosophical studies</T></li>
            <li><strong><T>Spiritual Evolution:</T></strong>{" "}<T>Growth and transformation through practices</T></li>
            <li><strong><T>Path to Liberation:</T></strong>{" "}<T>Journey toward moksha and enlightenment</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>{"The D16 Kalamsa chart is essential for understanding:"}</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Spiritual practices and meditation</T></li>
            <li><T>Connection with higher consciousness</T></li>
            <li><T>Understanding dharma and spiritual path</T></li>
            <li><T>Religious and philosophical inclinations</T></li>
            <li><T>Inner transformation and awakening</T></li>
            <li><T>Relationship with gurus and spiritual teachers</T></li>
            <li><T>Path toward liberation and spiritual evolution</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>{"According to classical texts, Kalamsa (one-sixteenth division) is for analyzing spirituality and meditation. The 9th house represents dharma and spiritual practices, while the 12th house represents moksha (liberation)."}</T>
          </p>
          <p>
            <T>{"Jupiter indicates spiritual wisdom and guru guidance. Moon represents inner peace and meditation. Ketu shows spiritual detachment and liberation. Strong benefic influences in these houses indicate natural spiritual inclination and progress toward enlightenment."}</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-linear-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong Jupiter in 9th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>{"Indicates natural spiritual inclination, connection with gurus, and deep interest in dharma. Strong philosophical and spiritual pursuits. Guidance from spiritual teachers throughout life."}</T>
              </p>
            </div>
            <div className="bg-linear-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Moon-Ketu Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>{"Suggests strong meditation abilities, inner peace, and detachment from material world. Natural inclination toward spiritual practices and contemplation. Progress toward spiritual liberation."}</T>
              </p>
            </div>
            <div className="bg-linear-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>12th House with Benefics</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>{"Indicates strong spiritual practices, meditation, and connection with higher consciousness. Path toward moksha and liberation. Natural ability for spiritual disciplines and inner transformation."}</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
