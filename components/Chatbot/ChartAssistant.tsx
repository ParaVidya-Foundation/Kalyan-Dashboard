"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { m as motion } from "framer-motion"
import { ArrowUpRight, Minus, RotateCcw, SendHorizontal } from "lucide-react"
import { ChartDiagram } from "@/components/charts/chart-diagram"
import Orb from "@/components/ui/bits/LazyOrb"
import { newMessageId, useAssistantStore, type Message } from "@/lib/assistant-store"
import { SUGGESTED_QUESTIONS } from "@/lib/astro/assistant"
import { answerAboutChart, chartLabel, suggestionsFor } from "@/lib/astro/chart-reading"
import { useCurrentChart } from "@/lib/store"
import { useTr } from "@/lib/i18n"
import { questionToEnglish } from "@/lib/i18n/question"

const ICON_BUTTON = "rounded-lg p-1.5 text-gray-500 transition hover:bg-gray-200 hover:text-gray-800"

/** `page`: the chatbot is the whole page (/ai/chat), so it has the page's heading and a readable column. */
export default function ChartAssistant({ onClose, page = false, className = "" }: { onClose?: () => void; page?: boolean; className?: string }) {
  const tr = useTr()
  const { chart } = useCurrentChart()
  const { messages, focus, push, reset } = useAssistantStore()
  const [value, setValue] = useState("")
  const [thinking, setThinking] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  // A chart of another kundli stays in the conversation, but new questions use the current one.
  const division = focus && focus.chart === chart ? focus.division : null
  const lastId = messages[messages.length - 1]?.id

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    // Show a long answer from its start (with the question above it), anything else from its end.
    const last = el.querySelector<HTMLElement>("[data-last]")
    const top = last && last.offsetHeight > el.clientHeight * 0.6 ? last.offsetTop - 56 : el.scrollHeight
    el.scrollTo({ top, behavior: "smooth" })
  }, [lastId, thinking])

  const ask = async (question: string) => {
    const text = question.trim()
    if (!text || thinking) return
    setValue("")
    push({ id: newMessageId(), role: "user", text })
    setThinking(true)
    await new Promise((r) => setTimeout(r, 220))
    push({ id: newMessageId(), role: "assistant", answer: answerAboutChart(questionToEnglish(text), chart, division) })
    setThinking(false)
  }

  const last = messages[messages.length - 1]
  const Heading = page ? "h1" : "h2"
  const column = page ? "mx-auto w-full max-w-3xl" : ""

  return (
    <div className={`flex h-full min-h-0 w-full flex-col overflow-hidden rounded-3xl border border-gray-200 bg-[#f7f7f7] shadow-[0_12px_40px_rgba(0,0,0,0.08)] ${className}`}>
      <div className="grid grid-cols-[4rem_1fr_4rem] items-center px-3 pb-2 pt-4">
        <span />
        <div className="min-w-0 text-center">
          <Heading className="text-lg font-semibold uppercase tracking-tight text-gray-900">{tr(page ? "AI Chatbot" : "AI Chat")}</Heading>
          {chart && <p className="truncate text-xs text-gray-600">{chart.input.name}</p>}
        </div>
        <div className="flex justify-end">
          {messages.length > 0 && (
            <button onClick={reset} className={ICON_BUTTON} aria-label={tr("Clear conversation")} title={tr("Clear conversation")}>
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          {onClose && (
            <button onClick={onClose} className={ICON_BUTTON} aria-label={tr("Hide chat")} title={tr("Hide chat")}>
              <Minus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div ref={scroller} className="relative flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-3" aria-live="polite">
        {messages.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="m-auto flex w-full max-w-sm flex-col items-center px-1 text-center">
            <div className="relative flex h-28 w-28 items-center justify-center">
              <Orb hoverIntensity={0.8} rotateOnHover hue={220} />
            </div>
            <p className="mt-4 max-w-[34ch] text-balance text-sm leading-relaxed text-gray-700">
              {chart ? tr("Click any chart to ask about it, or ask about your Lagna, planets, houses, dashas or yogas.") : tr("Generate a kundli to ask about its charts, or ask what a term means.")}
            </p>
            <Chips questions={SUGGESTED_QUESTIONS.slice(0, chart ? 4 : 1)} onPick={ask} stacked className="mt-5" />
          </motion.div>
        ) : (
          // Short conversations sit at the bottom, next to the input.
          <div className={`mt-auto space-y-3 ${column}`}>
            {messages.map((m) => (
              <motion.div key={m.id} data-last={m.id === lastId ? "" : undefined} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
                <Bubble message={m} page={page} />
              </motion.div>
            ))}
            {last?.role === "chart" && division === last.division && <Chips questions={suggestionsFor(last.division)} onPick={ask} />}
            {thinking && (
              <div className="flex w-fit gap-1 rounded-2xl rounded-tl-none bg-[#dcdcdc] px-3.5 py-3" aria-label={tr("Answering")}>
                {[0, 120, 240].map((delay) => (
                  <span key={delay} className="h-1.5 w-1.5 animate-bounce rounded-full bg-gray-500" style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={`px-3 pb-3 pt-1 ${column}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void ask(value)
          }}
          className="flex items-center gap-1 rounded-full border border-gray-500 bg-white pl-4 pr-1 focus-within:border-gray-900 focus-within:ring-1 focus-within:ring-gray-900"
        >
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            maxLength={300}
            placeholder={tr("Get Your Prediction")}
            aria-label={division ? tr("Ask about your {division} chart", { division: chartLabel(division) }) : tr("Ask about your kundli")}
            autoComplete="off"
            className="h-11 min-w-0 flex-1 bg-transparent text-[15px] text-gray-900 outline-none placeholder:text-gray-600"
          />
          <button type="submit" disabled={!value.trim() || thinking} aria-label={tr("Send")} className="rounded-full p-2.5 text-gray-700 transition hover:bg-gray-100 disabled:opacity-50">
            <SendHorizontal className="h-5 w-5 fill-current" />
          </button>
        </form>
        <p className="mt-2 text-center text-[11px] text-gray-600">{tr("Rule-based reading, not professional advice.")}</p>
      </div>
    </div>
  )
}

/** `stacked`: one under another, all the same width. */
function Chips({ questions, onPick, stacked = false, className = "" }: { questions: readonly string[]; onPick: (q: string) => void; stacked?: boolean; className?: string }) {
  const tr = useTr()
  return (
    <div className={`${stacked ? "grid w-full gap-2" : "flex flex-wrap gap-1.5"} ${className}`}>
      {questions.map((q) => (
        <button key={q} onClick={() => onPick(q)} className={`rounded-full border border-gray-300 bg-white text-gray-800 transition hover:border-gray-500 ${stacked ? "px-4 py-2.5 text-[13px]" : "px-3 py-1.5 text-xs"}`}>
          {tr(q)}
        </button>
      ))}
    </div>
  )
}

function Grey({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={`mr-auto rounded-2xl rounded-tl-none bg-[#dcdcdc] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-gray-900 ${wide ? "w-[92%]" : "w-fit max-w-[92%]"}`}>{children}</div>
}

function Bubble({ message: m, page }: { message: Message; page: boolean }) {
  const tr = useTr()
  if (m.role === "user") return <div className="ml-auto w-fit max-w-[88%] break-words rounded-2xl bg-[#ecfb8f] px-3.5 py-2 text-[13.5px] text-gray-900">{tr(m.text)}</div>
  if (m.role === "chart") {
    return (
      <Grey wide>
        <p className="mb-1.5">{tr("Here is your {division} Chart", { division: chartLabel(m.division) })}</p>
        <div className={`bg-white p-1.5 ${page ? "max-w-md" : ""}`}>
          <ChartDiagram chart={m.chart} division={m.division} compact />
        </div>
      </Grey>
    )
  }
  return (
    <Grey>
      <div className="space-y-1.5">
        {m.answer.lines.map((l, i) => (
          <p key={i} className={l.startsWith("•") ? "pl-3 -indent-2.5" : ""}>
            {tr(l)}
          </p>
        ))}
      </div>
      {!!m.answer.links?.length && (
        <div className="flex flex-wrap gap-1.5 pb-0.5 pt-2.5">
          {m.answer.links.map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex items-center gap-0.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-gray-800 transition hover:bg-gray-50">
              {tr(l.label)}
              <ArrowUpRight className="h-3 w-3" aria-hidden />
            </Link>
          ))}
        </div>
      )}
    </Grey>
  )
}
