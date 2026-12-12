"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { AnimatePresence, m as motion } from "framer-motion"
import { ArrowUpRight, Minus, RotateCcw, Sparkles } from "lucide-react"
import { create } from "zustand"
import AIChatBox from "@/components/Chatbot/AIChatBox"
import Orb from "@/components/ui/bits/LazyOrb"
import { answerQuestion, SUGGESTED_QUESTIONS, type AssistantAnswer } from "@/lib/astro/assistant"
import { useCurrentChart } from "@/lib/store"

type Message = { id: string; role: "user" | "assistant"; text?: string; answer?: AssistantAnswer }

/** Conversation and panel state, kept in memory across page navigations (not persisted). */
export const useAssistantStore = create<{
  messages: Message[]
  open: boolean
  push: (m: Message) => void
  reset: () => void
  setOpen: (open: boolean) => void
}>((set) => ({
  messages: [],
  open: true,
  push: (m) => set((s) => ({ messages: [...s.messages, m] })),
  reset: () => set({ messages: [] }),
  setOpen: (open) => set({ open }),
}))

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export default function ChartAssistant({ onClose, className = "" }: { onClose?: () => void; className?: string }) {
  const { chart } = useCurrentChart()
  const { messages, push, reset } = useAssistantStore()
  const [thinking, setThinking] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" })
  }, [messages.length, thinking])

  const ask = async (text: string) => {
    push({ id: newId(), role: "user", text })
    setThinking(true)
    await new Promise((r) => setTimeout(r, 220))
    push({ id: newId(), role: "assistant", answer: answerQuestion(text, chart) })
    setThinking(false)
  }

  const started = messages.length > 0

  return (
    <div className={`flex h-full min-h-0 w-full flex-col overflow-hidden rounded-3xl border border-gray-200/80 bg-white shadow-[0_12px_40px_rgba(0,0,0,0.06)] ${className}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-5 py-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 font-mono text-lg font-semibold tracking-tight text-gray-900">
            <Sparkles className="h-4 w-4 text-fuchsia-500" aria-hidden />
            Chatbot
          </h2>
          <p className="mt-0.5 truncate text-xs text-gray-500">
            {chart ? `Answers from ${chart.input.name}'s chart` : "Ask kundli-based questions"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {started && (
            <button onClick={reset} className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700" aria-label="Clear conversation" title="Clear conversation">
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          {onClose && (
            <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700" aria-label="Hide chatbot" title="Hide chatbot">
              <Minus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4" aria-live="polite">
        {!started ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex h-full flex-col items-center justify-center text-center">
            <div className="relative flex h-28 w-28 items-center justify-center [@media(min-height:760px)]:h-36 [@media(min-height:760px)]:w-36">
              <Orb hoverIntensity={0.8} rotateOnHover hue={220} />
            </div>
            <p className="mt-3 max-w-[30ch] font-mono text-[12.5px] leading-relaxed text-gray-600">
              Ask about your Lagna, planets, houses, dashas or yogas. Answers are read straight from your calculated chart.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {SUGGESTED_QUESTIONS.slice(0, chart ? 6 : 3).map((s) => (
                <button
                  key={s}
                  onClick={() => ask(s)}
                  className="rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs text-gray-700 transition hover:border-fuchsia-200 hover:bg-fuchsia-50 hover:text-fuchsia-700"
                >
                  {s}
                </button>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.div key={m.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
                  {m.role === "user" ? (
                    <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-fuchsia-100 px-3.5 py-2 text-[13px] text-fuchsia-800">{m.text}</div>
                  ) : (
                    <div className="mr-auto max-w-[92%] space-y-1.5 rounded-2xl rounded-bl-sm bg-gray-100 px-3.5 py-2.5 text-[13px] leading-relaxed text-gray-800">
                      {m.answer!.lines.map((l, i) => (
                        <p key={i} className={l.startsWith("•") ? "pl-2" : ""}>
                          {l}
                        </p>
                      ))}
                      {m.answer!.links && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {m.answer!.links.map((l) => (
                            <Link
                              key={l.href}
                              href={l.href}
                              className="inline-flex items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-medium text-gray-700 shadow-sm ring-1 ring-gray-200 transition hover:text-fuchsia-700 hover:ring-fuchsia-200"
                            >
                              {l.label}
                              <ArrowUpRight className="h-3 w-3" aria-hidden />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {thinking && (
              <div className="mr-auto flex w-fit gap-1 rounded-2xl rounded-bl-sm bg-gray-100 px-3.5 py-3" aria-label="Answering">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:120ms]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-400 [animation-delay:240ms]" />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-gray-100 bg-white p-3">
        <AIChatBox onSend={ask} isSending={thinking} className="!border-gray-200 !bg-gray-50/70" />
      </div>
    </div>
  )
}
