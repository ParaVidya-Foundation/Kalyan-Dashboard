"use client"

import { useOptimistic, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Check } from "lucide-react"
import { setLesson } from "@/lib/education/actions"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

type Lesson = { slug: string; term: string; english?: string | null; short: string }

/** The material of a stage. Reading it is open to everyone; marking it as read needs an account. */
export function Lessons({ stage, lessons, read, canMark }: { stage: string; lessons: Lesson[]; read: string[]; canMark: boolean }) {
  const tr = useTr()
  const router = useRouter()
  const [, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [shown, show] = useOptimistic(read, (all: string[], slug: string) => (all.includes(slug) ? all.filter((x) => x !== slug) : [...all, slug]))
  const toggle = (slug: string) => start(async () => {
    show(slug)
    const result = await setLesson(stage, slug, !read.includes(slug)).catch(() => ({ ok: false as const, message: "Couldn't reach the server. Please try again." }))
    setError(result.ok ? null : result.message)
    if (result.ok) start(() => router.refresh())
  })
  return (
    <div>
      <ol className="divide-y divide-stone-200 rounded-2xl border border-stone-200 bg-white">
        {lessons.map((l) => {
          const on = shown.includes(l.slug)
          return (
            <li key={l.slug} className="flex items-start gap-3 p-4 sm:gap-4 sm:p-5">
              {canMark && (
                <button type="button" role="checkbox" aria-checked={on} aria-label={tr("Mark {name} as read", { name: l.term })} onClick={() => toggle(l.slug)}
                  className="-m-2 grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-amber-600">
                  <span className={cn("grid size-6 place-items-center rounded-full border-2 transition-colors", on ? "border-emerald-700 bg-emerald-700 text-white" : "border-stone-400 hover:border-amber-700")}>{on && <Check className="size-4" strokeWidth={3} aria-hidden />}</span>
                </button>
              )}
              <div className="min-w-0">
                <Link href={`/education/library/${l.slug}`} className="font-semibold text-stone-900 underline-offset-4 hover:text-amber-800 hover:underline">{l.term}{l.english ? ` (${l.english})` : ""}</Link>
                <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-stone-600">{l.short}</p>
              </div>
            </li>
          )
        })}
      </ol>
      {error && <p role="alert" className="mt-3 text-sm text-red-800">{tr(error)}</p>}
    </div>
  )
}
