import fontkit from "@pdf-lib/fontkit"

/**
 * Fontkit joins the letters of Indian scripts with one generator function that was compiled for a helper its package
 * doesn't bring along. This is that helper, as far as that one function needs it: run a step, hand out its value, go on.
 */
type Context = { prev: number; next: number | "end"; stop: () => void }
const runtime = {
  mark: <T,>(f: T) => f,
  wrap(step: (c: Context) => unknown) {
    let done = false
    const context: Context = { prev: 0, next: 0, stop: () => void (done = true) }
    const iterator = {
      next() {
        const value = done ? undefined : step(context)
        return { value: done ? undefined : value, done }
      },
      [Symbol.iterator]: () => iterator,
    }
    return iterator
  },
}
const world = globalThis as { regeneratorRuntime?: unknown }
world.regeneratorRuntime ??= runtime

export type Outline = { commands: { command: string; args: number[] }[] }
export type Shaped = { glyphs: { id: number; path: Outline }[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[] }
export type ShapedFont = { unitsPerEm: number; layout: (text: string) => Shaped }
type Anchors = { applyAnchor?: (mark: unknown, base: unknown, at: number) => void }
export function openFont(bytes: Uint8Array): ShapedFont {
  const font = fontkit.create(bytes) as unknown as ShapedFont & { _layoutEngine?: { engine?: { GPOSProcessor?: Anchors } } }
  // A font may say "no fixed place" for a sign on a letter. Fontkit stops with an error there; the sign should just keep its usual place.
  const marks = font._layoutEngine?.engine?.GPOSProcessor
  const place = marks?.applyAnchor
  if (marks && place) marks.applyAnchor = function (mark, base, at) { if (base) place.call(this, mark, base, at) }
  return font
}
export { fontkit }
