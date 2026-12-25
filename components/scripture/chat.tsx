"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { History, Plus, Trash2 } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { Bubble, ChatLog, ChatShell } from "@/components/education/Book/chat-shell"
import ChatBox from "@/components/education/Book/chatbox"
import { SignInDialog } from "@/components/auth/sign-in-dialog"
import { useTr } from "@/lib/i18n"
import { EXAMPLES } from "@/lib/scripture/examples"
import { SCHOOLS, type School } from "@/lib/scripture/catalog"
import { type ConversationSummary, type SavedAnswer, type ScriptureAnswer, type VerseCard as Verse } from "@/lib/scripture/types"
import { ApiError } from "@/lib/services/http"
import { scriptureService } from "@/lib/services/scripture-service"
import { cn } from "@/lib/utils"
import { AnswerView } from "./answer"
import { BUTTON, FOCUS, PANEL } from "./frame"
import { Label, VerseCard } from "./verse-card"

/** The colours of the gradient chat for the parts shared with the reading pages. */
const COLOURS = cn("[--s-bg:#ffffff] [--s-card:#ffffff] [--s-soft:#faf5ff] [--s-ink:#1f2937] [--s-muted:#4b5563] [--s-line:#e5e7eb] [--s-accent:#a21caf] [--s-on:#ffffff] [color-scheme:light]")
const CHIP = "rounded-xl bg-white px-3 py-1.5 text-left text-[13px] text-gray-700 ring-1 ring-black/10 transition-colors hover:text-fuchsia-700 hover:ring-fuchsia-300"

type Turn = { key: string; question: string; answer?: ScriptureAnswer; saved?: boolean; verses?: Verse[]; stage?: "searching" | "writing"; error?: string }

/** The open conversation of each scripture is remembered for this tab, so a reload does not lose it. */
const keyOf = (work: string) => `kalyan:scripture-chat:${work}`
const rememberFor = (work: string, id: string | null) => {
  try {
    if (id) sessionStorage.setItem(keyOf(work), id)
    else sessionStorage.removeItem(keyOf(work))
  } catch {}
}

export function ScriptureChat({ work: { slug: work, title }, schools, initialQuestion }: { work: { slug: string; title: string }; schools: School[]; initialQuestion: string }) {
  const tr = useTr()
  const { status } = useAuth()
  const [turns, setTurns] = useState<Turn[]>([])
  /** A question put into the input box; `n` makes a repeated one count again. */
  const [draft, setDraft] = useState({ text: initialQuestion, n: 0 })
  const [chosen, setChosen] = useState<School[]>([])
  const [waiting, setWaiting] = useState<string | null>(null)
  const [panel, setPanel] = useState(false)
  const conversation = useRef<string | null>(null)
  const running = useRef<AbortController | null>(null)
  const log = useRef<HTMLDivElement>(null)
  const last = useRef<HTMLDivElement>(null)
  const busy = !!turns.at(-1)?.stage

  const change = (key: string, turn: Partial<Turn>) => setTurns((all) => all.map((t) => (t.key === key ? { ...t, ...turn } : t)))

  const remember = useCallback((id: string | null) => rememberFor(work, id), [work])
  const open = useCallback(async (id: string, signal?: AbortSignal) => {
    const { messages } = await scriptureService.conversation(id, signal)
    if (signal?.aborted || running.current) return
    conversation.current = id
    remember(id)
    setTurns(messages.flatMap((m, i) => (m.role === "assistant" ? [{ key: String(m.id), question: ((q) => (q?.role === "user" ? q.text : ""))(messages[i - 1]), answer: m.answer, saved: m.saved }] : [])))
  }, [remember])

  useEffect(() => {
    const controller = new AbortController()
    let id: string | null = null
    try {
      id = sessionStorage.getItem(keyOf(work))
    } catch {}
    if (id) open(id, controller.signal).catch((e) => e instanceof ApiError && e.status < 500 && remember(null))
    return () => {
      controller.abort()
      running.current?.abort()
      running.current = null
    }
  }, [open, remember, work])

  useEffect(() => {
    // Only the window scrolls, to the newest question.
    if (turns.length && last.current) log.current?.scrollTo({ top: last.current.offsetTop - 16 })
  }, [turns.length, busy])

  const ask = async (question: string) => {
    question = question.trim()
    if (question.length < 2 || running.current) return
    const controller = new AbortController()
    running.current = controller
    const key = crypto.randomUUID()
    setTurns((all) => [...all, { key, question, stage: "searching" }])
    try {
      await scriptureService.ask({ question, schools: chosen, works: [work], conversationId: conversation.current }, (event) => {
        if (event.type === "stage") change(key, { stage: event.stage })
        if (event.type === "verses") change(key, { verses: event.verses })
        if (event.type === "answer") {
          conversation.current = event.answer.conversationId
          remember(event.answer.conversationId)
          change(key, { answer: event.answer, stage: undefined, verses: undefined })
        }
      }, controller.signal)
    } catch (error) {
      if (controller.signal.aborted) change(key, { stage: undefined, error: "Stopped." })
      else if (error instanceof ApiError && error.status === 401) {
        setTurns((all) => all.filter((t) => t.key !== key))
        setWaiting(question)
      } else {
        if (error instanceof ApiError && error.status === 404) {
          conversation.current = null
          remember(null)
        }
        change(key, { stage: undefined, verses: undefined, error: error instanceof ApiError ? error.message : "I couldn't reach the server. Please check your connection and try again." })
      }
    } finally {
      if (running.current === controller) running.current = null
    }
  }

  const fresh = () => {
    running.current?.abort()
    running.current = null
    conversation.current = null
    remember(null)
    setTurns([])
    setPanel(false)
  }

  return (
    <>
      <ChatShell className={COLOURS}>
        <h1 className="sr-only">{tr("Chat with {title}", { title })}</h1>
        {(status === "signed-in" || !!turns.length) && (
          <div className="mb-4 flex flex-wrap justify-end gap-2">
            {status === "signed-in" && <button type="button" aria-expanded={panel} onClick={() => setPanel(!panel)} className={BUTTON}><History aria-hidden />{tr("History")}</button>}
            {!!turns.length && <button type="button" onClick={fresh} className={BUTTON}><Plus aria-hidden />{tr("New question")}</button>}
          </div>
        )}
        {panel && <div className="mb-4"><Past onOpen={(id) => { running.current?.abort(); running.current = null; setPanel(false); return open(id) }} onRemoved={(id) => id === conversation.current && fresh()} /></div>}

        <ChatLog ref={log} busy={busy} className="h-[54dvh] lg:h-[calc(100dvh-24rem)]">
          <Bubble role="assistant">
            <p>{tr("Hi 👋 I'm your AI teacher for {title}. Ask any question about it. 🤔", { title })}</p>
            <p className="mt-1 text-[13px] text-gray-600">{tr("Every answer shows its verses and sources, and says so when the text has no answer.")}</p>
            {!turns.length && (
              <span className="mt-3 flex flex-wrap gap-2 whitespace-normal">
                {(EXAMPLES[work] ?? []).map((q) => <button key={q} type="button" onClick={() => void ask(tr(q))} className={cn(CHIP, FOCUS)}>{tr(q)}</button>)}
              </span>
            )}
          </Bubble>
          {turns.map((t, i) => (
            <div key={t.key} ref={i === turns.length - 1 ? last : undefined} className="flex flex-col gap-4">
              <Bubble role="user">{t.question}</Bubble>
              {t.stage && <p role="status" className="w-fit animate-pulse rounded-2xl bg-white/90 px-4 py-3 text-[15px] text-gray-600 shadow-sm ring-1 ring-black/5 motion-reduce:animate-none">{tr(t.stage === "searching" ? "Searching the texts…" : "Writing, and checking every quotation against its source…")}</p>}
              {t.error && <Bubble role="assistant"><span role="alert">{tr(t.error)}</span></Bubble>}
              {!!t.verses?.length && <Bubble role="assistant" className="max-w-full space-y-3 whitespace-normal sm:max-w-[80%]">{t.verses.map((v) => <VerseCard key={`${v.work}${v.verse}`} verse={v} />)}</Bubble>}
              {t.answer && <Bubble role="assistant" className="max-w-full whitespace-normal sm:max-w-[80%]"><AnswerView answer={t.answer} saved={!!t.saved} onAsk={i === turns.length - 1 ? (q) => void ask(q) : undefined} /></Bubble>}
            </div>
          ))}
        </ChatLog>

        <div className="mt-5">
          {schools.length > 1 && (
            <fieldset className="mb-3 flex flex-wrap items-center gap-x-4 text-sm">
              <legend className="sr-only">{tr("Limit the search")}</legend>
              {schools.map((s) => (
                <label key={s} className="flex min-h-11 cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={chosen.includes(s)} onChange={(e) => setChosen(e.target.checked ? [...chosen, s] : chosen.filter((x) => x !== s))} className="size-4 accent-fuchsia-600" />
                  {tr(SCHOOLS[s])}
                </label>
              ))}
            </fieldset>
          )}
          <ChatBox key={draft.n} onSend={(q) => void ask(q)} initialValue={draft.text} disabled={busy} onStop={busy ? () => running.current?.abort() : undefined} placeholder={tr("Ask in English or Hindi, name a verse, or type a line of it")} labels={{ question: tr("Your question"), send: tr("Ask"), stop: tr("Stop") }} />
        </div>
      </ChatShell>

      <SignInDialog
        open={waiting !== null}
        onClose={() => { setDraft((d) => ({ text: waiting ?? "", n: d.n + 1 })); setWaiting(null) }}
        onSignedIn={() => { const q = waiting; setWaiting(null); if (q) void ask(q) }}
        next={`/education/chat?scripture=${work}`}
        title="Sign in to ask the scriptures"
        text="Your question is kept. We'll answer it as soon as you're signed in."
      />
    </>
  )
}

/** Saved answers and recent conversations of the signed-in person. */
function Past({ onOpen, onRemoved }: { onOpen: (id: string) => Promise<void>; onRemoved: (id: string) => void }) {
  const tr = useTr()
  const [data, setData] = useState<{ recent: ConversationSummary[]; saved: SavedAnswer[] } | null>(null)
  const [error, setError] = useState("")
  /** Deleting asks once more, in place. */
  const [sure, setSure] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    scriptureService.list(controller.signal).then(setData, () => controller.signal.aborted || setError("Your conversations are unavailable right now."))
    return () => controller.abort()
  }, [])
  const go = (id: string) => void onOpen(id).catch(() => setError("This conversation is unavailable right now."))
  const remove = async (id: string) => {
    if (sure !== id) return setSure(id)
    try {
      await scriptureService.remove(id)
      setData((d) => d && { recent: d.recent.filter((c) => c.id !== id), saved: d.saved.filter((s) => s.conversationId !== id) })
      onRemoved(id)
    } catch {
      setError("This conversation couldn't be deleted. Please try again.")
    }
  }
  const row = `min-h-11 flex-1 truncate rounded-lg px-3 text-left text-sm hover:bg-[var(--s-soft)] ${FOCUS}`
  return (
    <section aria-label={tr("History")} className={cn(PANEL, "grid gap-6 p-5 sm:grid-cols-2")}>
      {error && <p role="alert" className="text-sm sm:col-span-2">{tr(error)}</p>}
      {!data && !error && <p className="text-sm text-[var(--s-muted)]">{tr("Loading…")}</p>}
      {data && (
        <>
          <div className="min-w-0">
            <Label>Saved answers</Label>
            {!data.saved.length && <p className="mt-2 text-sm text-[var(--s-muted)]">{tr("Answers you save appear here.")}</p>}
            <ul className="mt-1">{data.saved.map((s) => <li key={s.id} className="flex"><button type="button" className={row} onClick={() => go(s.conversationId)}>{s.question}</button></li>)}</ul>
          </div>
          <div className="min-w-0">
            <Label>Recent questions</Label>
            {!data.recent.length && <p className="mt-2 text-sm text-[var(--s-muted)]">{tr("Your questions appear here. Only you can see them.")}</p>}
            <ul className="mt-1">
              {data.recent.map((c) => (
                <li key={c.id} className="flex items-center">
                  <button type="button" className={row} onClick={() => go(c.id)}>{c.title}</button>
                  <button type="button" onClick={() => void remove(c.id)} onBlur={() => setSure(null)} className={cn("grid min-h-11 min-w-11 place-items-center rounded-lg px-2 text-sm text-[var(--s-muted)] hover:text-[var(--s-accent)]", FOCUS)}>
                    {sure === c.id ? tr("Delete?") : <><Trash2 aria-hidden className="size-4" /><span className="sr-only">{tr("Delete this conversation")}</span></>}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  )
}
