"use client"

import { useTr } from "@/lib/i18n"
import { PANEL } from "./frame"

export function Unavailable() {
  const tr = useTr()
  return <p className={`${PANEL} p-8 text-center`}>{tr("The scripture library is unavailable right now. Please try again later.")}</p>
}
