import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T, Tx } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D27 Saptavimshamsa Chart - Strength and Weakness | Kalyan Dashboard",
  description: "Strength and weakness. This chart shows how well supported each planet is.",
};

export default function D27ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader title="D27 • Saptavimshamsa Chart" subtitle="Strength and weakness. This chart shows how well supported each planet is." />

        <ChartSwitcher division={27} />

        <ChartSection title="What This Chart Represents">
          <p><T>The Saptavimshamsa, also called Bhamsa, divides each sign into twenty-seven equal parts of 1°06′40″. Parashara gives it for judging strength and weakness.</T></p>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4"><T>A planet well placed both here and in the birth chart is read as stronger. If it is weak here, its promise is read with more caution.</T></p>
          <p><Tx k="The rising sign of this chart changes about every {n} minutes, so an accurate birth time matters." v={{ n: "4.5" }} /></p>
        </ChartSection>
      </div>
    </section>
  );
}
