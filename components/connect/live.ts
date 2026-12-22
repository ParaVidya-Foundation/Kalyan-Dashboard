"use client"

import { useEffect, useRef } from "react"

/**
 * Live updates (app/api/live): one stream per tab, shared by everything on the page that listens.
 * "bell": a notification came, was read or went away. "network": someone followed or unfollowed
 * this person, or this person did so in another tab or on another device.
 * Changes made on this page are announced here too, so its other parts don't wait for the server.
 */
export type LiveEvent = "bell" | "network"
type Listener = (event: LiveEvent) => void

const listeners = new Set<Listener>()
let source: EventSource | null = null
let off = false
/** What was going on before this connection. */
let before: "open" | "hidden" | null = null

function connect() {
  if (source || off || typeof EventSource === "undefined") return
  source = new EventSource("/api/live")
  const asked = Date.now()
  for (const name of ["bell", "network"] as const) source.addEventListener(name, () => announce(name))
  source.addEventListener("off", () => stop(true))
  // The stream is opened again every minute. Something may have come in the moment between, or before a slow first one.
  source.addEventListener("ready", () => {
    const slow = !before && Date.now() - asked > 1000
    if (before || slow) announce("bell")
    if (before === "hidden" || slow) announce("network")
    before = "open"
  })
  // A 204 (no account, or live updates not set up) ends the stream for good: the page polls instead.
  source.onerror = () => {
    if (source?.readyState === EventSource.CLOSED) stop(true)
  }
}
function stop(forGood = false) {
  source?.close()
  source = null
  if (forGood) off = true
}
/** Tells every listener on this page, as the server would. */
export function announce(event: LiveEvent) {
  for (const l of listeners) l(event)
}

/** Calls `onEvent` for each live update while the component is shown and the tab is in view. */
export function useLive(onEvent: Listener, enabled = true) {
  const latest = useRef(onEvent)
  latest.current = onEvent
  useEffect(() => {
    if (!enabled) return
    const listener: Listener = (e) => latest.current(e)
    listeners.add(listener)
    const visibility = () => (document.hidden ? ((before &&= "hidden"), stop()) : connect())
    if (!document.hidden) connect()
    document.addEventListener("visibilitychange", visibility)
    return () => {
      listeners.delete(listener)
      document.removeEventListener("visibilitychange", visibility)
      if (!listeners.size) stop()
    }
  }, [enabled])
}
