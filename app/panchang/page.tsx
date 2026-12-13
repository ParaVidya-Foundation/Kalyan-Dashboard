import type { Metadata } from "next"
import { PanchangView } from "@/components/panchang/panchang-view"

export const metadata: Metadata = {
  title: "Daily Panchang - Tithi, Nakshatra, Rahu Kalam | Kalyan",
  description: "Today's Panchang for your city: tithi, nakshatra, yoga and karana with their times, sunrise and moonrise, Rahu Kalam, Choghadiya, Hora and rising signs.",
}

export default function Page() {
  return <PanchangView />
}
