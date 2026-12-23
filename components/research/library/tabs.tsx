"use client"

import Link from "next/link"
import { useTr } from "@/lib/i18n"
import { usePathname } from "next/navigation"

export function Tabs({ label, items }: { label: string; items: [href: string, text: string][] }) {
  const tr = useTr()
  const pathname = usePathname()
  return (
    <nav aria-label={tr(label)} className="-mx-4 overflow-x-auto border-b border-stone-200 px-4 sm:mx-0 sm:px-0">
      <ul className="flex gap-1">
        {items.map(([href, text], i) => {
          // The first tab is the start page; the others also stand for the pages below them.
          const on = i ? pathname.startsWith(href) : pathname === href
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? "page" : undefined} className={`inline-flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium ${on ? "border-amber-700 text-stone-900" : "border-transparent text-stone-600 hover:text-stone-900"}`}>{tr(text)}</Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
