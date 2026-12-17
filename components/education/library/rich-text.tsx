"use client"

import { Fragment, useEffect, useMemo } from "react"
import { parseLinks, slugsIn, type Library } from "@/lib/library"
import { autoLink } from "@/lib/library/autolink"
import { useLibrary } from "./library-context"
import { useLazyLibrary } from "./library-ctx"
import { Term } from "./term"

type Run = { text: string } | { slug: string; label: string }

/** `[[slug|label]]` links, then known terms found in the remaining plain text (each linked once). */
function runs(text: string, lib: Library, skip: Set<string>): Run[] {
  return parseLinks(text, lib).flatMap((seg) => ("slug" in seg ? [seg] : autoLink(seg.text, lib.matcher, skip)))
}

/** Library text: blank lines make paragraphs; links and known terms become terms with infotips. */
export function RichText({ text, self, className }: { text: string; self?: string; className?: string }) {
  const lib = useLibrary()
  const paragraphs = useMemo(() => {
    const skip = new Set([self ?? "", ...slugsIn(text)])
    return text.split(/\n\s*\n/).map((p) => runs(p, lib, skip))
  }, [text, self, lib])
  return (
    <>
      {paragraphs.map((p, i) => (
        <p key={i} className={className}>
          {p.map((seg, j) =>
            "slug" in seg ? (
              seg.slug === self ? <Fragment key={j}>{seg.label}</Fragment> : <Term key={j} slug={seg.slug}>{seg.label}</Term>
            ) : (
              <Fragment key={j}>{seg.text}</Fragment>
            ),
          )}
        </p>
      ))}
    </>
  )
}

/**
 * Plain text anywhere in the app with its astrology terms made into infotips. The text shows at
 * once; the terms appear when the browser is idle and the library has loaded.
 */
export function AutoTerms({ text, skip }: { text: string; skip?: string[] }) {
  const [lib, ensure] = useLazyLibrary()
  useEffect(() => {
    if (lib) return
    const idle = window.requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300))
    const id = idle(() => ensure())
    return () => (window.cancelIdleCallback ?? clearTimeout)(id as number)
  }, [lib, ensure])
  const skipKey = skip?.join() ?? ""
  const pieces = useMemo(() => (lib ? autoLink(text, lib.matcher, new Set(skipKey.split(","))) : [{ text }]), [lib, text, skipKey])
  return (
    <>
      {pieces.map((p, i) => ("slug" in p ? <Term key={i} slug={p.slug}>{p.label}</Term> : <Fragment key={i}>{p.text}</Fragment>))}
    </>
  )
}
