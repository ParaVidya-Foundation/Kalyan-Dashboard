"use client"

import type React from "react"
import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { AnimatePresence, m as motion } from "framer-motion"
import { MessageCircle, X } from "lucide-react"
import Sidebar from "@/components/layout/sidebar"
import ChartAssistant from "@/components/Chatbot/ChartAssistant"
import { PreviousKundli } from "@/components/users/previous-kundli"
import { useAssistantStore } from "@/lib/assistant-store"
import { isToolPath } from "@/lib/tool-sections"

/** Pages that already embed their own chat surface: no second chatbot there. */
const NO_CHAT: string[] = []

/**
 * Layout for every dashboard tool (dashboard, charts, dashas, calculations, advanced, AI tools):
 * left navigation sidebar, the page, and a chatbot that stays in view while the page scrolls.
 * Below the lg breakpoint the chatbot opens from a floating button as a bottom sheet.
 */
export function ToolShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ""
  const showChat = !NO_CHAT.some((p) => pathname.startsWith(p))
  const { open, setOpen, sheet, setSheet } = useAssistantStore()
  const isDashboard = pathname === "/dashboard"
  const chatOpen = showChat && open

  // A link followed from the chatbot closes the mobile sheet.
  useEffect(() => setSheet(false), [pathname, setSheet])

  // Track the site header's height so the sticky sidebar and chatbot sit just below it.
  useEffect(() => {
    const header = document.querySelector("body > div header, header")
    if (!header) return
    const apply = () => document.documentElement.style.setProperty("--header-h", `${Math.round(header.getBoundingClientRect().height)}px`)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(header)
    return () => ro.disconnect()
  }, [])

  return (
    <div className="relative flex w-full bg-gradient-to-br from-white via-gray-50/50 to-white">
      <Sidebar />

      <div className="flex min-w-0 flex-1 gap-5 px-3 py-5 sm:px-5 xl:gap-6 xl:px-6">
        <div className="min-w-0 flex-1">{children}</div>

        {(chatOpen || isDashboard) && (
          <aside className="hidden w-[300px] shrink-0 lg:block 2xl:w-[360px]" aria-label={isDashboard ? "Previous kundlis and chat" : "Chat"}>
            {isDashboard && <PreviousKundli className="mb-5" />}
            {chatOpen && <div className="sticky top-[calc(var(--header-h,64px)+1.25rem)] h-[calc(100dvh-var(--header-h,64px)-2.5rem)] max-h-[860px] min-h-[420px]">
              <ChartAssistant onClose={() => setOpen(false)} />
            </div>}
          </aside>
        )}
      </div>

      {showChat && (
        <>
          {/* Reopen button (desktop, when hidden) and launcher (below lg) */}
          <motion.button
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => (window.matchMedia("(min-width: 1024px)").matches ? setOpen(true) : setSheet(true))}
            className={`fixed bottom-5 right-5 z-40 inline-flex h-14 items-center gap-2 rounded-full bg-gradient-to-r from-fuchsia-500 to-rose-400 px-5 text-sm font-medium text-white shadow-[0_10px_30px_rgba(217,70,239,0.35)] ${open ? "lg:hidden" : ""} ${sheet ? "hidden" : ""}`}
            aria-label="Open chatbot"
          >
            <MessageCircle className="h-5 w-5" />
            <span className="hidden sm:inline">Ask your chart</span>
          </motion.button>

          <AnimatePresence>
            {sheet && (
              <motion.div className="fixed inset-0 z-[60] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px]" onClick={() => setSheet(false)} />
                <motion.div
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", stiffness: 260, damping: 30 }}
                  className="absolute inset-x-0 bottom-0 h-[85dvh] p-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:h-[78dvh] sm:w-[400px] sm:p-0"
                >
                  <button
                    onClick={() => setSheet(false)}
                    className="absolute -top-11 right-3 rounded-full bg-white p-2 text-gray-600 shadow-md sm:right-0"
                    aria-label="Close chatbot"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <ChartAssistant />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </div>
  )
}

/**
 * Mounted once in the root layout. Wraps every tool page in the same ToolShell instance, so the
 * sidebar (scroll position, collapse state) and the chatbot stay mounted when navigating between
 * sections such as /charts → /dasha. Per-section layouts would remount the shell on each crossing.
 */
export function ToolShellGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || ""
  return isToolPath(pathname) ? <ToolShell>{children}</ToolShell> : <>{children}</>
}
