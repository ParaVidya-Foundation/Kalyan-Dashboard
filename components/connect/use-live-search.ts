"use client"

import { useEffect, useRef, useTransition } from "react"
import { useRouter } from "next/navigation"

const WAIT = 350
const same = (values: Iterable<readonly [string, unknown]>) => {
  const kept = [...values].map(([k, v]): [string, string] => [k, String(v ?? "").trim()]).filter(([, v]) => v).sort(([a], [b]) => a.localeCompare(b))
  return new URLSearchParams(kept).toString()
}

/**
 * A search form whose address is the search. Results follow while typing, a moment after the last key,
 * and a newer search replaces one that is still on its way. The Search button adds a step to the
 * history. Without scripts it is an ordinary form (give it an `action`).
 */
export function useLiveSearch(path: string, filters: Record<string, string | undefined>) {
  const router = useRouter()
  const form = useRef<HTMLFormElement>(null)
  const timer = useRef<number | null>(null)
  const [pending, start] = useTransition()
  const shown = same(Object.entries(filters))
  const asked = useRef(shown)

  const go = (how: "push" | "replace") => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    const next = same(new FormData(form.current!) as unknown as Iterable<[string, string]>)
    if (next === asked.current) return
    asked.current = next
    start(() => router[how](next ? `${path}?${next}` : path, { scroll: false }))
  }

  // Back, forward and "Clear filters" change the address from outside: the fields follow.
  useEffect(() => {
    if (pending || timer.current || shown === asked.current) return
    asked.current = shown
    const values = new URLSearchParams(shown)
    for (const field of form.current?.elements ?? []) {
      if (field instanceof HTMLInputElement && field.type === "checkbox") field.checked = values.get(field.name) === field.value
      else if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = values.get(field.name) ?? ""
    }
  }, [shown, pending])
  useEffect(() => () => void (timer.current && window.clearTimeout(timer.current)), [])

  return {
    pending,
    form: {
      ref: form,
      action: path,
      role: "search",
      "aria-busy": pending,
      onSubmit: (e: React.FormEvent) => (e.preventDefault(), go("push")),
      onChange: () => {
        if (timer.current) window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => go("replace"), WAIT)
      },
    },
  }
}
