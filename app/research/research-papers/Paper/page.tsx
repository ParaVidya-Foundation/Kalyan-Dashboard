import { permanentRedirect } from "next/navigation"

/** The address of the old sample paper. */
export default function OldPaperPage() {
  permanentRedirect("/research/research-papers")
}
