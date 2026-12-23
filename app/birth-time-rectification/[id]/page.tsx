import type { Metadata } from "next"
import { SavedReport } from "@/components/rectification/saved-report"

export const metadata: Metadata = { title: "Saved report | Kalyan", robots: { index: false, follow: false } }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <SavedReport id={(await params).id} />
}
