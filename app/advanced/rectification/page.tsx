import { permanentRedirect } from "next/navigation"

/** The old "coming soon" address. */
export default function RectificationPage() {
  permanentRedirect("/birth-time-rectification")
}
