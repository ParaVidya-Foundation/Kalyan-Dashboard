"use client"

import { useCallback, useState } from "react"
import { useRouter } from "next/navigation"
import { change } from "@/lib/blogs/actions"
import type { ChangeInput, ChangeName } from "@/lib/blogs/types"
import type { ChangeResult } from "@/lib/research/types"

/** One change of the desk, then the page again with the new data. */
export function useRun() {
  const router = useRouter()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<{ message: string; needs?: string } | null>(null)
  const run = useCallback(async <N extends ChangeName>(name: N, input: ChangeInput<N>, key: string = name): Promise<ChangeResult> => {
    setBusy(key)
    setError(null)
    const result = await change(name, input).catch((): ChangeResult => ({ ok: false, message: "Couldn't reach the server. Please try again." }))
    setBusy(null)
    if (result.ok) router.refresh()
    else setError(result)
    return result
  }, [router])
  return { run, busy, error, setError }
}
