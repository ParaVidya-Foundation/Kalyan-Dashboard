import type { Metadata } from "next"
import { NumerologyAdmin } from "@/components/numerology/admin"

export const metadata: Metadata = { title: "Edit the Lo Shu content", robots: { index: false, follow: false } }

export default function Page() {
  return <NumerologyAdmin />
}
