import { Metadata } from "next";
import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D12 Dwadashamsa Chart - Parents & Ancestors | Kalyan Dashboard",
  description: "Explore your D12 Dwadashamsa Chart for analyzing parents, ancestors, lineage, past life karma, and inherited traits from family lineage.",
  keywords: "dwadashamsa chart, d12 chart, parents, ancestors, lineage, vedic astrology",
};

export default function D12ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D12 • Dwadashamsa Chart"
          subtitle="Parents, Ancestors, and Lineage. A divisional chart analyzing parents, ancestors, lineage, past life karma, and inherited traits from family lineage."
        />

        <ChartSwitcher division={12} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Relationship with parents</T></li>
            <li><T>Ancestral lineage and heritage</T></li>
            <li><T>Inherited traits and family karma</T></li>
            <li><T>Past life influences</T></li>
            <li><T>Paternal and maternal influences</T></li>
            <li><T>Family legacy and traditions</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Dwadashamsa chart divides each sign into twelve equal parts. This chart reveals information about parents, ancestors, and inherited karmic patterns.</T>
          </p>
          <p>
            <T>The 9th house represents father and paternal lineage, while the 4th house represents mother and maternal lineage. Strong benefics indicate supportive parents and positive ancestral influences. Understanding this chart helps recognize inherited traits and family karma that influence your life.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Parental Relations:</T></strong>{" "}<T>Relationship dynamics with father and mother</T></li>
            <li><strong><T>Inherited Traits:</T></strong>{" "}<T>Characteristics inherited from lineage</T></li>
            <li><strong><T>Ancestral Karma:</T></strong>{" "}<T>Family karma and blessings</T></li>
            <li><strong><T>Family Traditions:</T></strong>{" "}<T>Values and traditions passed down</T></li>
            <li><strong><T>Past Life Influences:</T></strong>{" "}<T>Karmic patterns from previous lives</T></li>
            <li><strong><T>Paternal Characteristics:</T></strong>{" "}<T>{"Traits from father's side"}</T></li>
            <li><strong><T>Maternal Characteristics:</T></strong>{" "}<T>{"Traits from mother's side"}</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D12 Dwadashamsa chart is valuable for understanding:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Relationship dynamics with parents</T></li>
            <li><T>Understanding inherited traits and family patterns</T></li>
            <li><T>Ancestral karma and past life influences</T></li>
            <li><T>Family legacy and heritage</T></li>
            <li><T>Recognizing parental influences on life</T></li>
            <li><T>Understanding family traditions and values</T></li>
            <li><T>Assessing blessings from ancestors</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Dwadashamsa (one-twelfth division) is for analyzing parents and ancestors. The 9th house represents father (Pitru) and 4th house represents mother (Matru).</T>
          </p>
          <p>
            <T>Sun is the natural significator of father, while Moon represents mother. Jupiter indicates wisdom and blessings from ancestors. Strong benefic influences show supportive parents, positive ancestral karma, and inherited wisdom that guides life.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong Sun in 9th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>{"Indicates supportive father, strong paternal lineage, and positive influence from father's side. Inherited wisdom and dharma from ancestors. Strong connection with paternal family traditions."}</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Moon with Benefics</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>{"Suggests loving mother, strong maternal lineage, and emotional support from mother's side. Positive ancestral blessings and strong family bonds. Inherited emotional wisdom and nurturing qualities."}</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Jupiter in Angular Houses</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates wisdom and fortune inherited from both parental lines. Strong ancestral blessings and positive family karma. Guidance and support from family lineage throughout life.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
