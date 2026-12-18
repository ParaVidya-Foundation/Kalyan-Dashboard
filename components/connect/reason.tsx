"use client"

import { SYSTEMS, type Suggested } from "@/lib/connect/types"
import { useTr } from "@/lib/i18n"

/** Why someone is suggested, in one line. */
export function Reason({ why }: { why: Suggested["why"] }) {
  const tr = useTr()
  if (why.coauthor) return <>{tr("You published together")}</>
  if (why.mutual) return <>{why.mutual === 1 ? tr("1 mutual connection") : tr("{n} mutual connections", { n: why.mutual })}</>
  return <>{tr("In common: {names}", { names: [...why.systems.map((s) => tr(SYSTEMS[s])), ...why.topics].slice(0, 3).join(", ") || tr("Country") })}</>
}
