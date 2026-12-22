"use client"

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react"
import { useRouter } from "next/navigation"
import { ImagePlus, Loader2, Minus, Plus } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { FormMessage } from "@/components/auth/form-parts"
import { Button } from "@/components/ui/button"
import { useTr } from "@/lib/i18n"

const VIEW = 512
type View = { zoom: number; x: number; y: number }
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Choose, crop (drag, wheel, slider or arrow keys), preview, replace or remove the profile photo. */
export function PhotoDialog({ open, onClose, hasPhoto }: { open: boolean; onClose: () => void; hasPhoto: boolean }) {
  const tr = useTr()
  const router = useRouter()
  const { refresh } = useAuth()
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    if (!open && dialog.current?.open) dialog.current.close()
  }, [open])

  // The image always covers the square: the crop can't show empty edges.
  const limited = (v: View, img = image): View => {
    if (!img) return v
    const scale = (VIEW / Math.min(img.naturalWidth, img.naturalHeight)) * v.zoom
    const mx = (img.naturalWidth * scale - VIEW) / 2
    const my = (img.naturalHeight * scale - VIEW) / 2
    return { zoom: v.zoom, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) }
  }
  const zoomTo = (zoom: number) => setView((v) => limited({ zoom: clamp(zoom, 1, 4), x: (v.x * zoom) / v.zoom, y: (v.y * zoom) / v.zoom }))
  const move = (dx: number, dy: number) => setView((v) => limited({ ...v, x: v.x + dx, y: v.y + dy }))

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d")
    if (!ctx || !image) return
    const scale = (VIEW / Math.min(image.naturalWidth, image.naturalHeight)) * view.zoom
    const w = image.naturalWidth * scale
    const h = image.naturalHeight * scale
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, VIEW, VIEW)
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(image, (VIEW - w) / 2 + view.x, (VIEW - h) / 2 + view.y, w, h)
  }, [image, view])

  const choose = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError(null)
    if (file.size > 20 * 1024 * 1024) return setError("Choose a photo smaller than 20 MB.")
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      setView({ zoom: 1, x: 0, y: 0 })
      setImage(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      setError("This file can't be opened as a photo. Try a JPEG or PNG.")
    }
    img.src = url
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 40 : 10
    const moves: Record<string, () => void> = {
      ArrowLeft: () => move(-step, 0),
      ArrowRight: () => move(step, 0),
      ArrowUp: () => move(0, -step),
      ArrowDown: () => move(0, step),
      "+": () => zoomTo(view.zoom + 0.1),
      "=": () => zoomTo(view.zoom + 0.1),
      "-": () => zoomTo(view.zoom - 0.1),
    }
    if (!moves[e.key]) return
    e.preventDefault()
    moves[e.key]()
  }
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return
    const ratio = VIEW / e.currentTarget.getBoundingClientRect().width
    move((e.clientX - drag.current.x) * ratio, (e.clientY - drag.current.y) * ratio)
    drag.current = { x: e.clientX, y: e.clientY }
  }

  const close = () => {
    setImage(null)
    setError(null)
    onClose()
  }
  const send = async (init: RequestInit) => {
    setBusy(true)
    setError(null)
    try {
      const r = await fetch("/api/account/photo", init)
      if (!r.ok) return setError(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "That didn't work. Please try again.")
      await refresh()
      router.refresh()
      close()
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }
  const save = () =>
    canvas.current?.toBlob((blob) => (blob ? void send({ method: "POST", body: blob, headers: { "Content-Type": blob.type } }) : setError("This photo couldn't be prepared. Try another one.")), "image/jpeg", 0.92)

  return (
    <dialog
      ref={dialog}
      aria-labelledby="photo-title"
      onClose={close}
      onCancel={(e) => busy && e.preventDefault()}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-3xl bg-white p-6 font-inter text-stone-900 shadow-2xl backdrop:bg-[#12112a]/60 backdrop:backdrop-blur-sm"
    >
      <h2 id="photo-title" className="font-playfair text-2xl">
        {tr("Profile photo")}
      </h2>
      <p className="mt-1 text-sm text-stone-600">{tr("It appears on your public profile. You can choose who sees it in your profile's privacy settings.")}</p>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} className="sr-only" tabIndex={-1} aria-label={tr("Photo file")} />

      {image ? (
        <div className="mt-5">
          <div className="relative overflow-hidden rounded-2xl bg-stone-900">
            <canvas
              ref={canvas} width={VIEW} height={VIEW} tabIndex={0} role="img"
              aria-label={tr("Photo crop. Drag or use the arrow keys to move it, plus and minus to zoom.")}
              className="block aspect-square w-full cursor-grab touch-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-amber-400 active:cursor-grabbing"
              onKeyDown={onKeyDown}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                drag.current = { x: e.clientX, y: e.clientY }
              }}
              onPointerMove={onPointerMove}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              onWheel={(e) => zoomTo(view.zoom - e.deltaY / 600)}
            />
            <div className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_999px_rgba(18,17,42,.55)] ring-2 ring-white/80" />
          </div>
          <div className="mt-4 flex items-center gap-3 text-stone-600">
            <Minus className="h-4 w-4" aria-hidden />
            <input type="range" min="1" max="4" step="0.01" value={view.zoom} onChange={(e) => zoomTo(Number(e.target.value))} aria-label={tr("Zoom")} className="h-6 w-full accent-amber-600" />
            <Plus className="h-4 w-4" aria-hidden />
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="mt-5 flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 px-4 py-12 text-stone-700 transition-colors hover:border-amber-500 hover:bg-amber-50">
          <ImagePlus className="h-7 w-7 text-amber-700" aria-hidden />
          <span className="font-medium">{hasPhoto ? tr("Choose a new photo") : tr("Choose a photo")}</span>
          <span className="text-xs text-stone-600">{tr("JPEG, PNG or WebP")}</span>
        </button>
      )}

      {error && (
        <div className="mt-4">
          <FormMessage ok={false}>{tr(error)}</FormMessage>
        </div>
      )}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {image && (
          <>
            <Button onClick={save} disabled={busy} className="rounded-full bg-yellow-500 px-6 text-gray-900 hover:bg-yellow-400">
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {busy ? tr("Saving…") : tr("Save photo")}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => input.current?.click()} className="rounded-full">
              {tr("Choose another")}
            </Button>
          </>
        )}
        {!image && hasPhoto && (
          <Button variant="outline" disabled={busy} onClick={() => void send({ method: "DELETE" })} className="rounded-full border-red-300 text-red-700 hover:bg-red-50">
            {busy ? tr("Removing…") : tr("Remove photo")}
          </Button>
        )}
        <Button variant="ghost" disabled={busy} onClick={close} className="ml-auto rounded-full">
          {tr("Cancel")}
        </Button>
      </div>
    </dialog>
  )
}
