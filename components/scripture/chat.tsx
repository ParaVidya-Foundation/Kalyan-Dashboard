"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ArrowUp, History, Plus, Square, Trash2 } from "lucide-react"
import { useAuth } from "@/components/auth/auth-provider"
import { SignInDialog } from "@/components/auth/sign-in-dialog"
import { useTr } from "@/lib/i18n"
import { SCHOOLS, type School } from "@/lib/scripture/catalog"
import { MAX_QUESTION, type ConversationSummary, type SavedAnswer, type ScriptureAnswer, type VerseCard as Verse } from "@/lib/scripture/types"
import { ApiError } from "@/lib/services/http"
import { scriptureService } from "@/lib/services/scripture-service"
import { cn } from "@/lib/utils"
import { AnswerView } from "./answer"
import { BUTTON, FOCUS, PANEL } from "./frame"
import { Label, VerseCard } from "./verse-card"

type Turn = { key: string; question: string; answer?: ScriptureAnswer; saved?: boolean; verses?: Verse[]; stage?: "searching" | "writing"; error?: string }

/** The open conversation is remembered for this tab, so a reload does not lose it. */
const KEY = "kalyan:scripture-chat"
const remember = (id: string | null) => {
  try {
    if (id) sessionStorage.setItem(KEY, id)
    else sessionStorage.removeItem(KEY)
  } catch {}
}

const EXAMPLES = ["What does Gita 2.47 say?", "How can a restless mind be controlled?", "What happens to the soul when the body dies?"]

export function ScriptureChat({ works, schools, initialWork, initialQuestion }: { works: { slug: string; title: string }[]; initialWork: string; schools: School[]; initialQuestion: string }) {
  const tr = useTr()
  const { status } = useAuth()
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState(initialQuestion)
  const [chosen, setChosen] = useState<School[]>([])
  const [work, setWork] = useState(initialWork)
  const asked = works.find((w) => w.slug === work)?.title
  const [waiting, setWaiting] = useState<string | null>(null)
  const [panel, setPanel] = useState(false)
  const conversation = useRef<string | null>(null)
  const running = useRef<AbortController | null>(null)
  const last = useRef<HTMLLIElement>(null)
  const busy = !!turns.at(-1)?.stage

  const change = (key: string, turn: Partial<Turn>) => setTurns((all) => all.map((t) => (t.key === key ? { ...t, ...turn } : t)))

  const open = useCallback(async (id: string, signal?: AbortSignal) => {
    const { messages } = await scriptureService.conversation(id, signal)
    if (signal?.aborted || running.current) return
    conversation.current = id
    remember(id)
    setTurns(messages.flatMap((m, i) => (m.role === "assistant" ? [{ key: String(m.id), question: ((q) => (q?.role === "user" ? q.text : ""))(messages[i - 1]), answer: m.answer, saved: m.saved }] : [])))
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let id: string | null = null
    try {
      id = sessionStorage.getItem(KEY)
    } catch {}
    // Someone who chose a book starts a new conversation; earlier ones are in the history.
    if (id && !initialWork) open(id, controller.signal).catch((e) => e instanceof ApiError && e.status < 500 && remember(null))
    return () => {
      controller.abort()
      running.current?.abort()
      running.current = null
    }
  }, [open, initialWork])

  useEffect(() => {
    if (turns.length) last.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  }, [turns.length])

  const ask = async (question: string) => {
    question = question.trim()
    if (question.length < 2 || running.current) return
    const controller = new AbortController()
    running.current = controller
    const key = crypto.randomUUID()
    setTurns((all) => [...all, { key, question, stage: "searching" }])
    setText("")
    try {
      await scriptureService.ask({ question, schools: chosen, works: work ? [work] : [], conversationId: conversation.current }, (event) => {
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
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-playfair text-3xl font-semibold sm:text-4xl">{asked ? tr("Chat with {title}", { title: asked }) : tr("Ask the scriptures")}</h1>
          <p className="mt-2 leading-relaxed text-[var(--s-muted)]">{tr("Every answer shows its verses and sources. The library holds the Bhagavad Gita so far, and says so when it has no answer.")}</p>
        </div>
        <div className="flex gap-2">
          {status === "signed-in" && (
            <button type="button" aria-expanded={panel} onClick={() => setPanel(!panel)} className={BUTTON}><History aria-hidden />{tr("History")}</button>
          )}
          {!!turns.length && <button type="button" onClick={fresh} className={BUTTON}><Plus aria-hidden />{tr("New question")}</button>}
        </div>
      </div>

      {panel && <Past onOpen={(id) => { running.current?.abort(); running.current = null; setPanel(false); return open(id) }} onRemoved={(id) => id === conversation.current && fresh()} />}

      {!turns.length && (
        <ul className="grid gap-3 sm:grid-cols-3">
          {EXAMPLES.map((q) => (
            <li key={q}><button type="button" onClick={() => void ask(tr(q))} className={cn(PANEL, "h-full min-h-16 w-full p-4 text-left text-sm font-medium transition-colors hover:bg-[var(--s-soft)]", FOCUS)}>{tr(q)}</button></li>
          ))}
        </ul>
      )}

      <ol className="space-y-12">
        {turns.map((t, i) => (
          <li key={t.key} ref={i === turns.length - 1 ? last : undefined} className="scroll-mt-24 space-y-5">
            <h2 className="font-playfair text-xl font-semibold sm:text-2xl">{t.question}</h2>
            {t.stage && (
              <p role="status" className="flex items-center gap-3 text-sm text-[var(--s-muted)]">
                <span aria-hidden className="size-2 animate-pulse rounded-full bg-[var(--s-accent)] motion-reduce:animate-none" />
                {tr(t.stage === "searching" ? "Searching the texts…" : "Writing, and checking every quotation against its source…")}
              </p>
            )}
            {t.error && <p role="alert" className={cn(PANEL, "p-5")}>{tr(t.error)}</p>}
            {t.verses?.map((v) => <VerseCard key={`${v.work}${v.verse}`} verse={v} />)}
            {t.answer && <AnswerView answer={t.answer} saved={!!t.saved} onAsk={i === turns.length - 1 ? (q) => void ask(q) : undefined} />}
          </li>
        ))}
      </ol>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void ask(text)
        }}
        className={cn(PANEL, "sticky bottom-3 z-10 p-3 shadow-lg shadow-black/5")}
      >
        <div className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void ask(text)
              }
            }}
            rows={2}
            maxLength={MAX_QUESTION}
            aria-label={tr("Your question")}
            placeholder={tr("Ask in English or Hindi, name a verse, or type a line of it")}
            className={cn("min-h-12 flex-1 resize-none rounded-xl bg-transparent px-3 py-2 text-base placeholder:text-[var(--s-muted)]", FOCUS)}
          />
          {busy ? (
            <button type="button" onClick={() => running.current?.abort()} className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-[var(--s-accent)] text-[var(--s-on)]", FOCUS)}><Square aria-hidden className="size-4" /><span className="sr-only">{tr("Stop")}</span></button>
          ) : (
            <button type="submit" disabled={text.trim().length < 2} className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-[var(--s-accent)] text-[var(--s-on)] disabled:opacity-40", FOCUS)}><ArrowUp aria-hidden className="size-5" /><span className="sr-only">{tr("Ask")}</span></button>
          )}
        </div>
        {(works.length > 1 || schools.length > 1) && (
          <fieldset className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--s-line)] px-3 pt-2 text-sm">
            <legend className="sr-only">{tr("Limit the search")}</legend>
            {works.length > 1 && (
              <select aria-label={tr("Text")} value={work} onChange={(e) => setWork(e.target.value)} className={cn("min-h-11 rounded-lg border border-[var(--s-line)] bg-[var(--s-card)] px-2 text-base sm:text-sm", FOCUS)}>
                <option value="">{tr("All texts")}</option>
                {works.map((w) => <option key={w.slug} value={w.slug}>{w.title}</option>)}
              </select>
            )}
            {schools.length > 1 && schools.map((s) => (
              <label key={s} className="flex min-h-11 cursor-pointer items-center gap-2">
                <input type="checkbox" checked={chosen.includes(s)} onChange={(e) => setChosen(e.target.checked ? [...chosen, s] : chosen.filter((x) => x !== s))} className="size-4 accent-[var(--s-accent)]" />
                {tr(SCHOOLS[s])}
              </label>
            ))}
          </fieldset>
        )}
      </form>

      <SignInDialog
        open={waiting !== null}
        onClose={() => { setText(waiting ?? ""); setWaiting(null) }}
        onSignedIn={() => { const q = waiting; setWaiting(null); if (q) void ask(q) }}
        next="/scripture"
        title="Sign in to ask the scriptures"
        text="Your question is kept. We'll answer it as soon as you're signed in."
      />
    </div>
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
