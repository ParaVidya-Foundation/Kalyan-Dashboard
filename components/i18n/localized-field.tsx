"use client"

import type { ComponentProps } from "react"
import { useTr } from "@/lib/i18n"

/** Form controls for server-rendered pages whose placeholder follows the interface language. */
export function LocalizedInput({ placeholder = "", ...props }: ComponentProps<"input">) {
  const text = useTr()(placeholder)
  return <input placeholder={text} aria-label={text} {...props} />
}

export function LocalizedTextarea({ placeholder = "", ...props }: ComponentProps<"textarea">) {
  const text = useTr()(placeholder)
  return <textarea placeholder={text} aria-label={text} {...props} />
}
