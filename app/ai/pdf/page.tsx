import { ReportCentre } from "@/components/reports/report-centre"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata({
  title: "PDF Report Centre: Kundli, Career, Gemstone and Numerology Reports | Kalyan",
  description: "Make a PDF from your own kundli: a full astrology report, or career, wealth, health, marriage, gemstone, dasha, Lo Shu and numerology reports. Every reading names its source.",
  path: "/ai/pdf",
  image: "kundli",
})

export default function Page() {
  return <ReportCentre />
}
