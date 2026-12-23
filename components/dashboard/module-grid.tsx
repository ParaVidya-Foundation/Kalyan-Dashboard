"use client"

import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { moduleByHref, type NavModule } from "@/lib/nav/modules"

/**
 * The dashboard's tiles. Names, descriptions and icons come from the one module list, and every
 * group uses this grid, so a tile has the same size in every section. Columns follow the width of
 * the panel itself, which changes when the sidebar is folded.
 */
export function ModuleGrid({ hrefs }: { hrefs: readonly string[] }) {
  const items = hrefs.map(moduleByHref).filter((m): m is NavModule => !!m)
  return (
    <div className="@container">
      <ul className="grid grid-cols-2 gap-3 @xl:grid-cols-3 @xl:gap-4 @[44rem]:grid-cols-5 @[44rem]:gap-3 @4xl:gap-4">
        {items.map((m) => (
          <li key={m.href} className="reveal">
            <Tile item={m} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function Tile({ item }: { item: NavModule }) {
  const tr = useTr()
  const Icon = item.icon
  return (
    <Link
      href={item.href}
      className="group relative flex h-48 flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white p-4 @[44rem]:p-3 @4xl:p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition duration-300 ease-out hover:border-amber-300 hover:shadow-[0_12px_28px_-12px_rgba(180,83,9,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 motion-safe:hover:-translate-y-1 motion-safe:active:translate-y-0 motion-safe:active:scale-[0.98]"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200/70 transition duration-300 group-hover:bg-amber-500 group-hover:text-white group-hover:ring-amber-500">
        <Icon className="h-[22px] w-[22px] transition-transform duration-500 ease-out motion-safe:group-hover:rotate-[15deg] motion-safe:group-hover:scale-110" strokeWidth={1.8} aria-hidden />
      </span>
      {item.soon ? (
        <span className="absolute right-2.5 top-3 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">{tr("Soon")}</span>
      ) : (
        <ArrowUpRight aria-hidden className="absolute right-4 top-4 h-4 w-4 text-amber-600 opacity-0 transition duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:-translate-x-1 motion-safe:translate-y-1 motion-safe:group-hover:translate-x-0 motion-safe:group-hover:translate-y-0" />
      )}
      <span className="mt-auto line-clamp-3 break-words text-sm @xl:text-[15px] @[44rem]:text-sm @4xl:text-[15px] font-semibold leading-tight text-gray-900">{tr(item.label)}</span>
      {!item.soon && <span className="mt-1 line-clamp-2 text-xs leading-snug text-gray-600">{tr(item.desc)}</span>}
    </Link>
  )
}
