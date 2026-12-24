import type { ReactNode } from "react"
import { ScriptureFrame } from "@/components/scripture/frame"

export default function ScriptureLayout({ children }: { children: ReactNode }) {
  return <ScriptureFrame>{children}</ScriptureFrame>
}
