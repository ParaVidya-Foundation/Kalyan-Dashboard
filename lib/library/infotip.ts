/**
 * The infotip's behaviour, kept free of React and the DOM so it can be tested directly.
 *
 * Desktop: pointing with a mouse, pen or trackpad opens the tip, moving away closes it; a click pins it open.
 * Touch: hover events are ignored (touch screens fire them around a tap), the tap pins it open
 * and a second tap, a tap elsewhere or Escape closes it. Keyboard: focus opens it, Escape closes.
 */
export type TipState = { open: boolean; pinned: boolean }
export type TipEvent =
  | { type: "enter" | "leave"; pointer: string }
  | { type: "focus" }
  | { type: "blur" }
  | { type: "click" }
  | { type: "outside" }
  | { type: "escape" }

export const CLOSED: TipState = { open: false, pinned: false }

export function nextTip(s: TipState, e: TipEvent): TipState {
  switch (e.type) {
    case "enter":
      return e.pointer !== "touch" && !s.pinned ? { open: true, pinned: false } : s
    case "leave":
      return e.pointer !== "touch" && !s.pinned ? CLOSED : s
    case "focus":
      return s.open ? s : { open: true, pinned: false }
    case "blur":
      return s.pinned ? s : CLOSED
    case "click":
      return s.open && s.pinned ? CLOSED : { open: true, pinned: true }
    case "outside":
    case "escape":
      return CLOSED
  }
}

export type Rect = { top: number; bottom: number; left: number; width: number }
export type Placement = { top: number; left: number; width: number; above: boolean }

/**
 * Where to put a tip for a term at `anchor`: below it if it fits, else above; never wider than
 * the screen less a margin, and kept inside the screen horizontally (so it fits a 320px phone).
 */
export function placeTip(anchor: Rect, viewport: { width: number; height: number }, tipHeight: number, { maxWidth = 320, gap = 8, margin = 8 } = {}): Placement {
  const width = Math.min(maxWidth, viewport.width - margin * 2)
  const left = Math.min(Math.max(margin, anchor.left + anchor.width / 2 - width / 2), viewport.width - width - margin)
  const fitsBelow = anchor.bottom + gap + tipHeight <= viewport.height - margin
  const fitsAbove = anchor.top - gap - tipHeight >= margin
  const above = !fitsBelow && fitsAbove
  return { top: above ? anchor.top - gap - tipHeight : anchor.bottom + gap, left, width, above }
}
