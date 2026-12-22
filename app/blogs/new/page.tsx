import { permanentRedirect } from "next/navigation"

/** The editor's earlier address. */
export default function NewArticlePage() {
  permanentRedirect("/blogs/write")
}
