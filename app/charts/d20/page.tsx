import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D20 Vimsamsa Chart - Spiritual Progress | Kalyan Dashboard",
  description: "Explore your D20 Vimsamsa Chart for analyzing spiritual progress, religious practices, devotion, and deeper connection with divine energies.",
  keywords: "vimsamsa chart, d20 chart, spiritual progress, devotion, vedic astrology",
};

export default function D20ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D20 • Vimsamsa Chart"
          subtitle="Spiritual Progress and Devotion. A divisional chart analyzing spiritual progress, religious practices, devotion, and deeper connection with divine energies."
        />

        <ChartSwitcher division={20} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Spiritual progress and evolution</T></li>
            <li><T>Religious practices and devotion</T></li>
            <li><T>Connection with divine energies</T></li>
            <li><T>Spiritual disciplines and sadhana</T></li>
            <li><T>Religious rituals and ceremonies</T></li>
            <li><T>Divine blessings and grace</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Vimsamsa chart divides each sign into twenty equal parts. This chart reveals deeper spiritual progress, religious practices, and devotion to divine principles.</T>
          </p>
          <p>
            <T>Strong Jupiter, Moon, and Ketu indicate strong spiritual progress. The 9th house represents dharma and religious practices, while the 12th house shows spiritual disciplines. Benefic influences reveal natural devotion and connection with divine energies.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Spiritual Progress:</T></strong>{" "}<T>Level of advancement on spiritual path</T></li>
            <li><strong><T>Devotion:</T></strong>{" "}<T>Sincere dedication to spiritual practices</T></li>
            <li><strong><T>Divine Connection:</T></strong>{" "}<T>Relationship with divine energies and grace</T></li>
            <li><strong><T>Spiritual Disciplines:</T></strong>{" "}<T>Regular practice of sadhana and meditation</T></li>
            <li><strong><T>Religious Activities:</T></strong>{" "}<T>Participation in rituals and ceremonies</T></li>
            <li><strong><T>Divine Blessings:</T></strong>{" "}<T>Grace and support from higher forces</T></li>
            <li><strong><T>Spiritual Evolution:</T></strong>{" "}<T>Progress toward enlightenment</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D20 Vimsamsa chart is valuable for understanding:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Spiritual progress and evolution</T></li>
            <li><T>Religious practices and devotion</T></li>
            <li><T>Connection with divine energies and grace</T></li>
            <li><T>Spiritual disciplines and meditation practices</T></li>
            <li><T>Understanding religious inclinations</T></li>
            <li><T>Assessing progress toward liberation</T></li>
            <li><T>Divine blessings and spiritual support</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Vimsamsa (one-twentieth division) is for analyzing spiritual progress and devotion. The 9th house represents dharma and religious practices, while the 12th house represents moksha (liberation).</T>
          </p>
          <p>
            <T>Jupiter represents religious wisdom and spiritual guidance. Moon indicates devotion and emotional connection with the divine. Ketu shows spiritual detachment and renunciation. Strong benefic influences indicate natural spiritual progress and connection with divine grace.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Jupiter-Moon Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates strong devotion, regular spiritual practices, and emotional connection with divine. Natural inclination toward religious activities. Progress through sincere devotion and spiritual disciplines.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong 9th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests deep interest in dharma, religious studies, and spiritual practices. Strong connection with religious traditions and teachings. Guidance from spiritual texts and practices.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Ketu in Favorable Position</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates spiritual detachment, deep meditation practices, and progress toward liberation. Strong inner spiritual transformation. Natural inclination toward renunciation and spiritual disciplines.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
