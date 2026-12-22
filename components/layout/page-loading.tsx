import { T } from "@/lib/i18n"

/**
 * Shown instantly while a route's code/data streams in (only when it was not prefetched).
 * Renders inside the root layout, so the header, and for tool pages the sidebar and chatbot,
 * stay on screen during the transition.
 *
 * Only signed-in areas and searches use it, as their loading.tsx. A loading screen sends the answer's status
 * (200) before the page is known, so pages that can be missing or moved, such as /username, a paper or a project,
 * go without one: they show the progress line (./router-pulse) and answer with a real 404 or redirect.
 */
export default function Loading() {
  return (
    <section
      aria-busy="true"
      className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] animate-pulse rounded-3xl border border-gray-200/70 bg-white px-4 py-7 sm:px-7 sm:py-9 xl:px-9"
    >
      <span className="sr-only"><T>Loading page</T></span>
      <div className="mx-auto max-w-[90rem] space-y-5">
        <div className="h-8 w-2/5 rounded-lg bg-gray-100" />
        <div className="h-4 w-3/5 rounded bg-gray-100" />
        <div className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-gray-50" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-gray-50" />
      </div>
    </section>
  )
}
