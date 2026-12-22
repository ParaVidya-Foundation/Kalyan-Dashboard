import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D7 Saptamsa Chart - Children & Creativity | Kalyan Dashboard",
  description: "Explore your D7 Saptamsa Chart for analyzing children, progeny, creativity, artistic abilities, and potential for having offspring.",
  keywords: "saptamsa chart, d7 chart, children, progeny, creativity, fertility, vedic astrology",
};

export default function D7ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D7 • Saptamsa Chart"
          subtitle="Children, Creativity, and Progeny. A divisional chart specifically analyzing children, progeny matters, creativity, artistic abilities, and potential for having offspring."
        />

        <ChartSwitcher division={7} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Children and progeny matters</T></li>
            <li><T>Creative abilities and artistic talents</T></li>
            <li><T>Potential for having children</T></li>
            <li><T>Relationship with children</T></li>
            <li><T>Fertility and reproductive health</T></li>
            <li><T>Artistic expression and creativity</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Saptamsa chart divides each sign into seven equal parts. This chart is crucial for understanding matters related to children, creativity, and artistic expression.</T>
          </p>
          <p>
            <T>The 5th house (Putra Bhava - house of children) is most significant in this chart. Jupiter and Venus play important roles—Jupiter as the natural significator of children and Venus for creativity. Strong benefics indicate good relationship with children and creative talents. Malefic influences may show challenges in progeny matters.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Progeny Potential:</T></strong>{" "}<T>Likelihood of having children and their number</T></li>
            <li><strong><T>Child Relationship:</T></strong>{" "}<T>Nature of relationship with children</T></li>
            <li><strong><T>Creative Talents:</T></strong>{" "}<T>Artistic abilities and creative expression</T></li>
            <li><strong><T>Fertility Matters:</T></strong>{" "}<T>Reproductive health and fertility</T></li>
            <li><strong><T>Artistic Expression:</T></strong>{" "}<T>Talents in arts, music, or creative fields</T></li>
            <li><strong><T>Nurturing Abilities:</T></strong>{" "}<T>Capacity to nurture and guide children</T></li>
            <li><strong><T>Educational Pursuits:</T></strong>{" "}<T>Teaching and learning abilities</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D7 Saptamsa chart is essential for understanding:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Progeny matters and fertility concerns</T></li>
            <li><T>Relationship dynamics with children</T></li>
            <li><T>Creative pursuits and artistic careers</T></li>
            <li><T>Timing for planning children</T></li>
            <li><T>Understanding creative talents and expression</T></li>
            <li><T>Educational pursuits and learning abilities</T></li>
            <li><T>Predicting outcomes of creative projects</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to</T>{" "}<em><T>Brihat Parashara Hora Shastra</T></em><T>, the Saptamsa (one-seventh division) is specifically for analyzing children (Putra) and creativity. The 5th house is the Putra Bhava (house of children).</T>
          </p>
          <p>
            <T>Jupiter is the natural significator of children, while Venus represents creativity and arts. The Moon indicates fertility. When these planets are strong in the 5th house, the native is blessed with children and creative abilities. Putra Yoga (children-giving combinations) are analyzed in this chart.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong Jupiter in 5th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates blessed with children, good relationship with offspring, and strong creative abilities. Children bring joy and wisdom. Success in teaching, education, or creative fields.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Venus-Moon Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests artistic talents, creative expression, and harmonious relationship with children. Fertility and creative projects flourish. Natural talent for arts, music, or creative pursuits.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Putra Yoga Formation</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Special combinations indicating likelihood of having children, their number, and nature of relationship with progeny. Strong creative and artistic inclinations throughout life.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
