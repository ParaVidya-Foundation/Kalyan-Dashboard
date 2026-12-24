import type { Metadata } from "next"
import { ScriptureLibrary } from "@/components/scripture/library"
import { Unavailable } from "@/components/scripture/unavailable"
import { readCatalogue } from "@/lib/server/scripture/store"

export const metadata: Metadata = { title: "Scripture library", description: "The scriptures, translations and commentaries behind Scripture AI, with their sources and licences, and what is still missing.", alternates: { canonical: "/scripture/library" } }
export const dynamic = "force-dynamic"

export default async function ScriptureLibraryPage() {
  const catalogue = await readCatalogue().catch((error) => void console.error("[scripture]", error))
  return catalogue ? <ScriptureLibrary catalogue={catalogue} /> : <Unavailable />
}
