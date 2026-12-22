import { cn } from "@/lib/utils"

/** Class names shared by server and client components of the research pages. */
export const CARD = "rounded-2xl border border-stone-200 bg-white"
export const INPUT =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base text-stone-900 placeholder:text-stone-500 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-600/25 disabled:bg-stone-100 sm:text-sm"
export const LINK = "font-medium text-amber-800 underline-offset-4 hover:underline focus-visible:underline"
export const MAIN = "mx-auto min-h-[calc(100dvh-4rem)] w-full max-w-7xl space-y-8 px-4 py-8 font-inter sm:px-6 sm:py-10 2xl:py-14"
export const PROSE =
  "space-y-4 leading-relaxed text-stone-800 [&_a]:text-amber-800 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-amber-300 [&_blockquote]:pl-4 [&_code]:break-words [&_h1]:font-playfair [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:pt-2 [&_h2]:font-playfair [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_pre]:overflow-x-auto [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6"

const TONES = {
  primary: "bg-stone-900 text-white hover:bg-stone-700",
  plain: "border border-stone-300 bg-white text-stone-800 hover:bg-stone-50",
  danger: "border border-red-300 bg-white text-red-800 hover:bg-red-50",
}
export type Tone = keyof typeof TONES
export const btn = (tone: Tone = "primary", className?: string) =>
  cn(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    TONES[tone],
    className,
  )
