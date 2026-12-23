import { Rectification } from "@/components/rectification/rectification"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata({
  title: "Birth Time Rectification: Compare Possible Birth Times | Kalyan",
  description: "Check an uncertain birth time against dated life events with Parashari, KP and Jaimini rules. See which time ranges fit, what speaks against them and how sure the result is.",
  path: "/birth-time-rectification",
  image: "kundli",
})

export default function Page() {
  return <Rectification />
}
