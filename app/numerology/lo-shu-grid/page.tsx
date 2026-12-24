import { AskBooks } from "@/components/education/library/ask-books"
import { LoShuView } from "@/components/numerology/lo-shu-view"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata({
  title: "Lo Shu Grid Calculator: Mulank, Bhagyank and Missing Numbers | Kalyan",
  description: "Free Lo Shu Grid report from the date of birth in your account. See your 3 × 3 grid, Mulank and Bhagyank, missing and repeated numbers and all eight lines, with charts and every step shown.",
  path: "/numerology/lo-shu-grid",
  image: "kundli",
})

export default function Page() {
  return (
    <>
      <LoShuView />
      <AskBooks subject="numerology" />
    </>
  )
}
