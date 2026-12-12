import type { SyntheticEvent } from "react"

/** Generic placeholder that exists in /public. */
export const PLACEHOLDER_IMAGE = "/placeholder.svg"

/**
 * `onError` handler for <Image>/<img> that tries each fallback once, in order, then stops.
 *
 * next/image renders `srcset`; changing only `src` makes the browser re-pick the same
 * broken srcset candidate, fire `onError` again and loop forever. This clears srcset/sizes
 * and records progress on the element, so a missing image costs at most one extra
 * request per fallback.
 */
export function fallbackTo(...candidates: Array<string | null | undefined>) {
  const list = candidates.filter((c): c is string => typeof c === "string" && c.length > 0)
  return (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget
    const step = Number(img.dataset.fallbackStep ?? "0")
    if (step >= list.length) return
    img.dataset.fallbackStep = String(step + 1)
    img.removeAttribute("srcset")
    img.removeAttribute("sizes")
    img.src = list[step]
  }
}
