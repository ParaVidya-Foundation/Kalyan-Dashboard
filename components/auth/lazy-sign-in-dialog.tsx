"use client"

import { useEffect, useState, type ComponentProps } from "react"
import type { SignInDialog as Dialog } from "./sign-in-dialog"

let loaded: typeof Dialog | null = null
let loading: Promise<typeof Dialog> | null = null
const load = () =>
  (loading ??= import("./sign-in-dialog").then(
    (m) => (loaded = m.SignInDialog),
    (error) => {
      loading = null
      throw error
    },
  ))

/**
 * The sign-in dialog without its forms in the page's first load. They are fetched once the page has settled,
 * so the dialog still opens at once; it stays mounted from then on, as before.
 */
export function SignInDialog(props: ComponentProps<typeof Dialog>) {
  const { open, onClose } = props
  const [Loaded, setLoaded] = useState<typeof Dialog | null>(() => loaded)
  useEffect(() => {
    if (Loaded) return
    let here = true
    const get = (failed?: () => void) => void load().then((d) => here && setLoaded(() => d), () => here && failed?.())
    if (open) {
      get(onClose)
      return () => void (here = false)
    }
    const idle = "requestIdleCallback" in window
    const timer = idle ? window.requestIdleCallback(() => get(), { timeout: 4000 }) : setTimeout(get, 1500)
    return () => {
      here = false
      if (idle) window.cancelIdleCallback(timer as number)
      else clearTimeout(timer)
    }
  }, [Loaded, open, onClose])
  return Loaded ? <Loaded {...props} /> : null
}
