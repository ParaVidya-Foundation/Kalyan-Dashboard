import { Metadata } from "next";

import { DivisionalChartHeader } from "@/components/charts/divisional-chart-header";
import { ChartSwitcher } from "@/components/charts/ChartSwitcher";
import { ChartSection } from "@/components/charts/chart-section";
import { T } from "@/lib/i18n"

export const metadata: Metadata = {
  title: "D10 Dasamsa Chart - Career & Profession | Kalyan Dashboard",
  description: "Explore your D10 Dasamsa Chart for career analysis, profession, reputation, social status, and professional achievements throughout life.",
  keywords: "dasamsa chart, d10 chart, career, profession, reputation, vedic astrology",
};

export default function D10ChartPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-[90rem]">
        <DivisionalChartHeader
          title="D10 • Dasamsa Chart"
          subtitle="Career, Profession, and Reputation. A divisional chart dedicated to career, profession, reputation, social status, and professional achievements throughout life."
        />

        <ChartSwitcher division={10} />

        <ChartSection title="What This Chart Represents">
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Career and profession</T></li>
            <li><T>Professional achievements and reputation</T></li>
            <li><T>Social status and recognition</T></li>
            <li><T>Professional skills and expertise</T></li>
            <li><T>Career growth and promotions</T></li>
            <li><T>Authority and power in profession</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="How Astrologers Interpret This Chart" delay={0.1}>
          <p className="mb-4">
            <T>The Dasamsa chart divides each sign into ten equal parts. This chart is specifically designed to analyze career matters, professional success, and reputation.</T>
          </p>
          <p>
            <T>The 10th house (Karma Bhava - house of career) is most significant for career. Strong planets here indicate professional success, recognition, and authority. Saturn and Sun are particularly important—Saturn for service and discipline, Sun for leadership and authority. Benefic influences show career growth and professional fulfillment.</T>
          </p>
        </ChartSection>

        <ChartSection title="What This Chart Reveals in Your Life" delay={0.2}>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><strong><T>Career Type:</T></strong>{" "}<T>Nature of profession and career path</T></li>
            <li><strong><T>Professional Success:</T></strong>{" "}<T>Achievements and recognition in career</T></li>
            <li><strong><T>Reputation:</T></strong>{" "}<T>Social status and public recognition</T></li>
            <li><strong><T>Authority:</T></strong>{" "}<T>Leadership abilities and power in profession</T></li>
            <li><strong><T>Career Growth:</T></strong>{" "}<T>Promotion patterns and professional development</T></li>
            <li><strong><T>Professional Skills:</T></strong>{" "}<T>Expertise and specializations</T></li>
            <li><strong><T>Career Honors:</T></strong>{" "}<T>Recognition and awards in profession</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="When This Chart Becomes Important" delay={0.3}>
          <p className="mb-4">
            <T>The D10 Dasamsa chart is essential for:</T>
          </p>
          <ul className="space-y-3 list-disc list-inside text-gray-700">
            <li><T>Career guidance and profession selection</T></li>
            <li><T>Predicting professional success and growth</T></li>
            <li><T>Understanding reputation and social status</T></li>
            <li><T>Timing career changes and promotions</T></li>
            <li><T>Analyzing professional relationships</T></li>
            <li><T>Assessing authority and leadership potential</T></li>
            <li><T>Predicting career milestones and achievements</T></li>
          </ul>
        </ChartSection>

        <ChartSection title="Classical References" delay={0.4}>
          <p className="mb-4">
            <T>According to classical texts, Dasamsa (one-tenth division) is specifically for analyzing career and profession (Karma). The 10th house is Karma Bhava (house of career and actions).</T>
          </p>
          <p>
            <T>Sun represents authority, leadership, and government positions. Saturn represents service, discipline, and career longevity. Jupiter indicates teaching, advisory, or wisdom-based professions. When these planets are strong in the 10th house, the native achieves professional success and recognition. Raj Yoga (royal combinations) in this chart indicate high professional achievement.</T>
          </p>
        </ChartSection>

        <ChartSection title="Sample Analysis" delay={0.5}>
          <div className="space-y-5">
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Strong 10th House with Benefics</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates successful career, professional recognition, and authority. Career brings reputation and social status. Professional fulfillment throughout life with steady growth and achievements.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Sun-Saturn Combination</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Suggests career in government, administration, or leadership roles. Success through discipline, hard work, and authoritative positions. Long-lasting professional career with authority and respect.</T>
              </p>
            </div>
            <div className="bg-gradient-to-r from-yellow-50/80 to-yellow-50/40 border-l-4 border-yellow-400 p-5 sm:p-6 rounded-r-xl shadow-sm">
              <p className="font-semibold text-gray-900 mb-2 text-lg"><T>Jupiter in 10th House</T></p>
              <p className="text-gray-700 text-[15px] leading-relaxed">
                <T>Indicates career in teaching, advisory roles, law, or wisdom-based professions. Professional growth through knowledge and guidance. Respected position in academic or advisory fields.</T>
              </p>
            </div>
          </div>
        </ChartSection>
      </div>
    </section>
  );
}
