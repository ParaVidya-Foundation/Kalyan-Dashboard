import { T } from "@/lib/i18n"

export default function Loading() {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-[#fffbf2] lg:grid-rows-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]" role="status">
      <span className="sr-only"><T>Loading</T></span>
      <div className="h-44 bg-[#1b1a38] lg:h-auto" />
      <div className="mx-auto w-full max-w-xl space-y-5 px-6 py-16 motion-safe:animate-pulse lg:py-40">
        <div className="h-10 w-3/4 rounded-xl bg-stone-200" />
        <div className="h-5 w-full rounded-lg bg-stone-200/70" />
        <div className="h-12 w-full rounded-xl bg-stone-200/70" />
      </div>
    </div>
  )
}
