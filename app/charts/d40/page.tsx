import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T, Tx } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D40 Khavedamsa Chart - Auspicious and Inauspicious Effects | Kalyan Dashboard",
  description: "Auspicious and inauspicious effects. Later authors also read the mother's side of the family from it.",
};

export default function D40ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader title="D40 • Khavedamsa Chart" subtitle="Auspicious and inauspicious effects. Later authors also read the mother's side of the family from it." />

        <ChartSwitcher division={40} />

        <ChartSection title="What This Chart Represents">
          <p><T>The Khavedamsa divides each sign into forty equal parts of 0°45′. Parashara gives it for auspicious and inauspicious effects.</T></p>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4"><T>It is read as a supporting view of the birth chart, not on its own. The link with the mother's family comes from later practice, not from Parashara's text.</T></p>
          <p><Tx k="The rising sign of this chart changes about every {n} minutes, so an accurate birth time matters." v={{ n: "3" }} /></p>
        </ChartSection>
      </div>
    </section>
  );
}
