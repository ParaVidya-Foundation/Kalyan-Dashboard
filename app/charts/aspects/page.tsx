import type { Metadata } from "next"
import { AspectsView } from "@/components/astro/views"

export const metadata: Metadata = {
  title: "Aspects & Conjunctions - Planetary Relationships | Kalyan Dashboard",
  description: "Analyze planetary aspects and conjunctions in your birth chart. Understand how planets influence each other through aspects and conjunctions, affecting various life areas.",
  keywords: "planetary aspects, conjunctions, planetary relationships, vedic astrology, birth chart aspects",
};

export default function Page() {
  return <AspectsView />
}
