import { Suspense, type ReactNode } from "react"
import { LibraryProvider } from "@/components/education/library/library-context"
import { LibraryShell } from "@/components/education/library/library-shell"

export default function LibraryLayout({ children }: { children: ReactNode }) {
  return (
    <LibraryProvider>
      <main className="min-h-screen bg-stone-50/60 px-4 py-6 sm:px-6 sm:py-8">
        <Suspense>
          <LibraryShell>{children}</LibraryShell>
        </Suspense>
      </main>
    </LibraryProvider>
  )
}
