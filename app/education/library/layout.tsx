import type { ReactNode } from "react"
import { LibraryProvider } from "@/components/education/library/library-context"
import { LibraryShell } from "@/components/education/library/library-shell"
import { publishedOverrides } from "@/lib/server/library"

/** Published edits appear at once (the editor refreshes these pages), or within five minutes. */
export const revalidate = 300

export default async function LibraryLayout({ children }: { children: ReactNode }) {
  const overrides = (await publishedOverrides()).map(({ entry, hidden }) => ({ entry, hidden }))
  return (
    <LibraryProvider published={overrides}>
      <div className="min-h-screen bg-stone-50/60 px-4 py-6 sm:px-6 sm:py-8">
        {/* No Suspense around this: an entry that doesn't exist would answer 200 instead of 404. */}
        <LibraryShell>{children}</LibraryShell>
      </div>
    </LibraryProvider>
  )
}
