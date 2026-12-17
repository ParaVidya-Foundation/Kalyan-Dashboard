import type { Metadata } from "next"
import { Suspense } from "react"
import { LibraryAdmin } from "@/components/education/library/library-admin"

export const metadata: Metadata = { title: "Edit the library", robots: { index: false, follow: false } }

export default function Page() {
  return (
    <Suspense>
      <LibraryAdmin />
    </Suspense>
  )
}
