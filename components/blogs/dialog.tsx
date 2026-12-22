"use client"

import { useEffect, useRef, type ReactNode } from "react"
import { X } from "lucide-react"
import { useTr } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** A dialog that is open for as long as it is on the page. Focus, Escape and the backdrop are the browser's own. */
export function Dialog({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const tr = useTr()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog ref={ref} aria-label={tr(title)} onClose={onClose} className={cn("m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-stone-200 bg-white p-0 font-inter shadow-xl backdrop:bg-stone-900/40", wide && "w-[min(56rem,calc(100vw-2rem))]")}>
      <div className="flex items-center justify-between gap-4 border-b border-stone-200 px-5 py-3">
        <h2 className="font-playfair text-lg font-semibold text-stone-900">{tr(title)}</h2>
        <button type="button" aria-label={tr("Close")} onClick={() => ref.current?.close()} className="grid size-11 place-items-center rounded-full text-stone-600 hover:bg-stone-100"><X className="size-5" aria-hidden /></button>
      </div>
      <div className="space-y-4 p-5">{children}</div>
    </dialog>
  )
}
