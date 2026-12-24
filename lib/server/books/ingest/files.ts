import "server-only"
import { createHash } from "node:crypto"
import { createReadStream } from "node:fs"
import { readdir, readFile, stat, writeFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { SUBJECT_IDS } from "@/lib/books/subjects"

/**
 * The folder with the original books, on the computer that processes them. It is outside `public/`
 * and never committed. Only the text of these books goes to the database; the files stay here.
 */
export const libraryDir = () => path.resolve(process.env.BOOK_LIBRARY_DIR?.trim() || "library")
/** Marks a job whose file is in the folder instead of in storage. */
const PREFIX = "library/"
export const toStoragePath = (file: string) => PREFIX + file
export const isLibraryFile = (storagePath: string) => storagePath.startsWith(PREFIX)

/** The file of a job, or null when it is not on this computer. */
export async function readLibraryFile(storagePath: string): Promise<Buffer | null> {
  const root = libraryDir()
  const full = path.resolve(root, storagePath.slice(PREFIX.length))
  if (!full.startsWith(root + path.sep)) return null
  return readFile(full).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null
    throw error
  })
}

export type FoundFile = { file: string; size: number; sha256: string }
const HASHES = ".hashes.json"
const SETTINGS = "books.json"

/** Every file in the folder and its subfolders. Hashes are remembered while size and date stay the same. */
export async function scanLibrary(): Promise<FoundFile[]> {
  const root = libraryDir()
  const entries = await readdir(root, { recursive: true, withFileTypes: true })
  const known = JSON.parse(await readFile(path.join(root, HASHES), "utf8").catch(() => "{}")) as Record<string, { size: number; at: number; sha256: string }>
  const next: typeof known = {}
  const files: FoundFile[] = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const full = path.join(entry.parentPath, entry.name)
    const file = path.relative(root, full).replaceAll("\\", "/")
    if (file === SETTINGS || file.split("/").some((part) => part.startsWith(".") || part.startsWith("~$"))) continue
    const { size, mtimeMs: at } = await stat(full)
    const sha256 = known[file]?.size === size && known[file].at === at ? known[file].sha256 : await hash(full)
    next[file] = { size, at, sha256 }
    files.push({ file, size, sha256 })
  }
  await writeFile(path.join(root, HASHES), JSON.stringify(next))
  return files.sort((a, b) => (a.file < b.file ? -1 : 1))
}

async function hash(file: string): Promise<string> {
  const sum = createHash("sha256")
  for await (const part of createReadStream(file)) sum.update(part as Buffer)
  return sum.digest("hex")
}

const settingsSchema = z.record(
  z.string(),
  z.strictObject({
    slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(100).optional(),
    title: z.string().min(1).max(300).optional(),
    author: z.string().min(1).max(300).optional(),
    rights: z.string().min(3).max(500).optional(),
    visibility: z.enum(["staff", "public"]).optional(),
    subjects: z.array(z.enum(SUBJECT_IDS)).max(12).optional(),
    language: z.enum(["eng", "hin", "hin+eng"]).optional(),
    forceOcr: z.boolean().optional(),
    outline: z.array(z.strictObject({ page: z.int().positive(), title: z.string().min(1).max(200) })).max(1000).optional(),
  }),
)
export type FileSettings = z.infer<typeof settingsSchema>[string]

/** Optional details per file, in library/books.json. A mistake in it stops the run instead of being ignored. */
export async function readSettings(): Promise<Record<string, FileSettings>> {
  const text = await readFile(path.join(libraryDir(), SETTINGS), "utf8").catch(() => "{}")
  const parsed = settingsSchema.safeParse(JSON.parse(text))
  if (!parsed.success) throw new Error(`library/books.json: ${parsed.error.issues.map((i) => `${i.path.join(" > ")}: ${i.message}`).join("; ")}`)
  return parsed.data
}
