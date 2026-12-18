import type { Metadata } from "next"
import { MatchReportPage } from "@/components/MatchMaking/report-page"

/** A reader's own report, kept in their browser: nothing here for a search engine. */
export const metadata: Metadata = { title: "Match Report", robots: { index: false, follow: true } }

export default function Page() {
  return <MatchReportPage />
}
