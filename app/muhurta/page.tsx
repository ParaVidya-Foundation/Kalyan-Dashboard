import type { Metadata } from "next"
import { MuhurtaView } from "@/components/panchang/muhurta-view"

export const metadata: Metadata = {
  title: "Muhurta - Good Times of the Day | Kalyan",
  description: "Find the good hours of any day in your city, and the hours to avoid, with the reason for each.",
}

export default function Page() {
  return <MuhurtaView />
}
