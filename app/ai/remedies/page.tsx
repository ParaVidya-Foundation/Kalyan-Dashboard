
import { AskBooks } from "@/components/education/library/ask-books"
import { T } from "@/lib/i18n"

export default function AIRemediesPage() {
  return (
    <section className="min-h-[calc(100dvh-var(--header-h,64px)-2.5rem)] rounded-3xl border border-gray-200/70 bg-white px-4 py-7 shadow-[0_8px_30px_rgba(0,0,0,0.03)] sm:px-7 sm:py-9 xl:px-9">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold text-gray-900"><T>{"AI Remedies & Solutions"}</T></h1>
        <p className="mt-3 text-gray-600"><T>AI-powered remedies and solutions coming soon.</T></p>
        <AskBooks subject="remedies" className="mt-6" />
      </div>
    </section>
  )
}

