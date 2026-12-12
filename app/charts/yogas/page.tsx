import type { Metadata } from "next"
import { YogasView } from "@/components/astro/views"

export const metadata: Metadata = {
  title: "Yogas & Doshas - Planetary Combinations | Kalyan Dashboard",
  description: "Explore planetary yogas (beneficial combinations) and doshas (afflictions) in your birth chart. Understand how planetary combinations affect your life patterns in Vedic astrology.",
  keywords: "yogas, doshas, planetary combinations, raj yoga, shani dosha, vedic astrology",
};

export default function Page() {
  return <YogasView />
}
