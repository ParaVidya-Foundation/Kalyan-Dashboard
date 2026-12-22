import { LoShuView } from "@/components/numerology/lo-shu-view"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata({
  title: "Lo Shu Grid Calculator: Mulank, Bhagyank and Missing Numbers | Kalyan",
  description: "Free Lo Shu Grid calculator. Enter your date of birth to see your 3 × 3 grid, Mulank and Bhagyank, missing and repeated numbers and all eight lines, with every step shown.",
  path: "/numerology/lo-shu-grid",
  image: "kundli",
})

export default function Page() {
  return <LoShuView />
}
