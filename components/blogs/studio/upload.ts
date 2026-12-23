import { DESKS, type DeskName } from "@/lib/blogs/desks"
import { MAX_PICTURE_BYTES, type Picture } from "@/lib/blogs/types"

const TYPES = ["image/jpeg", "image/png", "image/webp"]
export const ACCEPT = TYPES.join(",")

/** Phone photos are often larger than the server takes. Those are made smaller here first; the server checks and rebuilds every picture either way. */
async function shrink(file: File): Promise<Blob> {
  if (file.size <= MAX_PICTURE_BYTES) return file
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error())), "image/webp", 0.88))
}

export async function uploadPicture(blog: string, file: File, desk: DeskName = "blog"): Promise<Picture> {
  if (!TYPES.includes(file.type)) throw new Error("Choose a JPEG, PNG or WebP picture.")
  const body = await shrink(file).catch(() => {
    throw new Error("This picture can't be read. Please try another file.")
  })
  const response = await fetch(`${DESKS[desk].api}/${blog}/pictures`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body }).catch(() => {
    throw new Error("Couldn't reach the server. Please try again.")
  })
  const data = await response.json().catch(() => ({ error: "Something went wrong. Please try again." }))
  if (!response.ok) throw new Error(data.error)
  return data as Picture
}
