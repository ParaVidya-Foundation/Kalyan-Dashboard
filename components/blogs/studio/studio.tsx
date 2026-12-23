"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { EditorContent, useEditor, type Editor } from "@tiptap/react"
import { AlertTriangle, Check, CloudOff, Eye, History as HistoryIcon, Loader2, Maximize2, Minimize2, Pencil, Settings2 } from "lucide-react"
import { Btn, Pill, useSignIn, When } from "@/components/research/library/kit"
import { LINK } from "@/components/research/library/styles"
import { change, latest } from "@/lib/blogs/actions"
import { Saver, type SaveAnswer, type SaveState } from "@/lib/blogs/autosave"
import { copiesOf, DESKS, type DeskName } from "@/lib/blogs/desks"
import { cleanDoc, countWords, EMPTY_DOC, type Doc } from "@/lib/blogs/doc"
import { preparePaste } from "@/lib/blogs/paste"
import { dropCopy, keepCopy, readCopy, type Copy } from "@/lib/blogs/recovery"
import { EDITABLE, STATUS, type Article, type BlogMe, type Choices, type Editing, type Picture, type Pictures, type Revision, type State } from "@/lib/blogs/types"
import { cn } from "@/lib/utils"
import { AiArticle } from "@/components/research/aiblogs/published"
import { ArticleView, type Shown } from "../article-view"
import { Dialog } from "../dialog"
import { extensions } from "./extensions"
import { History } from "./history"
import { Settings, slugProblem, urlProblem, type Meta } from "./settings"
import { Submit } from "./submit"
import { Toolbar, type Panel } from "./toolbar"
import { uploadPicture } from "./upload"

type Props = { me: BlogMe; choices: Choices; article: Editing | null; desk?: DeskName }
/** The newest version this window knows of. Going "back" shows a page as it was loaded, which may be older. */
const newest = new Map<string, number>()

const NOTHING: Meta = { title: "", subtitle: "", excerpt: "", cover: null, coverAlt: "", category: null, tags: [], references: [], seoTitle: "", seoDescription: "", slug: null }
const metaOf = (a: (Omit<Article, "slug"> & { slug?: string | null; slugAuto?: boolean }) | null): Meta =>
  a ? { title: a.title, subtitle: a.subtitle, excerpt: a.excerpt, cover: a.cover, coverAlt: a.coverAlt, category: a.category, tags: a.tags, references: a.references, seoTitle: a.seoTitle, seoDescription: a.seoDescription, slug: a.slugAuto ? null : (a.slug ?? null) } : NOTHING
const STAFF: State["status"][] = ["submitted", "review", "revision", "approved", "published", "unpublished"]

async function send(api: string, request: object, leaving: boolean): Promise<SaveAnswer> {
  const body = JSON.stringify(request)
  // Browsers let a page finish a request after it is gone only up to 64 KB; the copy on this device covers the rest.
  const response = await fetch(`${api}/save`, { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: leaving && body.length < 60_000, signal: leaving ? undefined : AbortSignal.timeout(20_000) })
  const data = await response.json().catch(() => ({}))
  if (response.ok) return { ok: true, state: data as State }
  const message = (data as { error?: string }).error ?? "The server didn't answer. Your text is kept on this device."
  return { ok: false, message, kind: response.status === 412 ? "conflict" : response.status === 401 ? "sign-in" : response.status >= 500 || response.status === 429 || response.status === 408 ? "retry" : "refused" }
}

export function Studio(props: Props) {
  const router = useRouter()
  const { article } = props
  const [wait, setWait] = useState(() => (article ? (newest.get(article.id) ?? 0) > article.version : location.pathname !== DESKS[props.desk ?? "blog"].write && location.pathname.startsWith(DESKS[props.desk ?? "blog"].edit(""))))
  useEffect(() => {
    if (!wait) return
    if (!article) return location.reload()
    if ((newest.get(article.id) ?? 0) <= article.version) setWait(false)
    else router.refresh()
  }, [wait, article, router])
  if (wait) return <p className="p-10 text-center text-stone-600" role="status">Loading the latest text…</p>
  return <Desk key={article?.id ?? "new"} {...props} />
}

function Desk({ me, choices, article, desk = "blog" }: Props) {
  const at = DESKS[desk], copies = copiesOf(desk, me.id)
  const router = useRouter()
  const own = article?.own ?? true
  const [state, setState] = useState<State | null>(article)
  const [meta, setMeta] = useState<Meta>(() => metaOf(article))
  const [pictures, setPictures] = useState<Pictures>(article?.pictures ?? {})
  const [save, setSave] = useState<SaveState>({ phase: "idle" })
  const [counts, setCounts] = useState({ words: article?.wordCount ?? 0, characters: 0, missingAlt: 0 })
  const [copy, setCopy] = useState<Copy | null>(() => readCopy(copies, article?.id ?? null))
  const [panel, setPanel] = useState<Panel>(null)
  const [mode, setMode] = useState<"edit" | "preview">("edit")
  const [settings, setSettings] = useState(false)
  const [full, setFull] = useState(false)
  const [open, setOpen] = useState<"submit" | "history" | "note" | null>(null)
  const [note, setNote] = useState<{ tone: "ok" | "bad"; text: string } | null>(null)
  const [uploads, setUploads] = useState(0)
  const [taken, setTaken] = useState<string | null>(null)
  const { ask, dialog: signIn } = useSignIn("Sign in again to keep saving", "Your session has ended. Your text is safe on this device and is saved as soon as you are signed in.")

  const canEdit = !state || (!state.deleted && (own ? EDITABLE : STAFF).includes(state.status))
  const now = useRef({ meta, pictures, taken, slug: state?.slugAuto === false ? state.slug : null, canEdit })
  Object.assign(now.current, { meta, pictures, taken, canEdit })
  const editorRef = useRef<Editor | null>(null)
  const written = useRef<Doc>(cleanDoc(article?.content ?? EMPTY_DOC))
  const latestCopy = useRef<ReturnType<typeof setTimeout> | null>(null)
  const asked = useRef(false)

  const snapshot = useCallback((): Article => {
    const { meta: m, taken: bad, slug } = now.current
    if (editorRef.current && !editorRef.current.isDestroyed) written.current = cleanDoc(editorRef.current.getJSON())
    return {
      ...m, slug: slugProblem(m.slug) || (bad && m.slug === bad) ? slug : m.slug,
      references: m.references.filter((r) => r.text.trim() || r.url).map((r) => ({ text: r.text, url: urlProblem(r.url) ? null : r.url })), content: written.current,
    }
  }, [])

  const saver = useRef<Saver>(null)
  if (!saver.current) {
    saver.current = new Saver({
      id: article?.id ?? null, version: article?.version ?? 0, snapshot, send: (request, leaving) => send(at.api, request, leaving),
      onState: (s) => setSave(s),
      onSaved: (next, clean) => {
        const first = !location.pathname.includes(next.id)
        newest.set(next.id, next.version)
        now.current.slug = next.slugAuto ? null : next.slug
        asked.current = false
        setState((old) => ({ ...old, ...next }))
        if (first && own) {
          // The article has a number now. The address follows without loading anything again.
          dropCopy(copies, null)
          if (location.pathname === at.write) window.history.replaceState(null, "", at.edit(next.id))
        }
        if (clean) dropCopy(copies, next.id)
      },
    })
    saver.current.manualOnly = !own
  }
  const s = saver.current

  const keep = useCallback(() => {
    if (s.dirty) keepCopy(copies, s.id, { at: Date.now(), version: s.version, article: snapshot() })
  }, [copies, s, snapshot])
  const touch = useCallback(() => {
    s.touch()
    if (latestCopy.current) clearTimeout(latestCopy.current)
    latestCopy.current = setTimeout(keep, 800)
  }, [s, keep])
  const set = useCallback((change: Partial<Meta>) => (setMeta((m) => ({ ...m, ...change })), touch()), [touch])

  const count = useCallback((editor: Editor) => {
    const text = editor.getText({ blockSeparator: "\n" })
    let missingAlt = 0
    editor.state.doc.descendants((n) => void (n.type.name === "image" && !n.attrs.alt.trim() && missingAlt++))
    setCounts({ words: countWords(text), characters: text.replace(/\n/g, "").length, missingAlt })
  }, [])
  const countLater = useRef<ReturnType<typeof setTimeout> | null>(null)

  const ensureId = async () => {
    if (!s.id && !(await s.flush())) throw new Error("The article couldn't be saved yet, so pictures can't be added. Please try again.")
    return s.id!
  }
  const addFiles = async (files: File[], place: (p: Picture) => void) => {
    setNote(null)
    for (const file of files) {
      setUploads((n) => n + 1)
      try {
        const picture = await uploadPicture(await ensureId(), file, desk)
        const { id, width, height, widths, ai } = picture
        now.current.pictures = { ...now.current.pictures, [id]: { width, height, widths, ai } }
        setPictures(now.current.pictures)
        place(picture)
      } catch (error) {
        setNote({ tone: "bad", text: error instanceof Error ? error.message : "The picture couldn't be added." })
      } finally {
        setUploads((n) => n - 1)
      }
    }
  }
  const addToText = (files: File[]) => addFiles(files.slice(0, 10), (p) => {
    const editor = editorRef.current
    // After the paragraph the cursor is in, and on with a new one.
    if (editor) editor.chain().insertContentAt(editor.state.selection.$to.depth ? editor.state.selection.$to.after(1) : editor.state.selection.to, [{ type: "image", attrs: { asset: p.id } }, { type: "paragraph" }]).run()
  })
  const files = useRef(addToText)
  files.current = addToText

  const editor = useEditor({
    extensions: useMemo(() => extensions((id) => now.current.pictures[id]), []),
    content: article?.content?.content.length ? article.content : null,
    editable: canEdit,
    // After mounting, not while rendering: Tiptap destroys an editor whose page takes longer than a moment to appear.
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    onUpdate: ({ editor: e }) => {
      touch()
      if (countLater.current) clearTimeout(countLater.current)
      countLater.current = setTimeout(() => !e.isDestroyed && count(e), 300)
    },
    editorProps: {
      attributes: { class: "blog-text", role: "textbox", "aria-multiline": "true", "aria-label": "Text of the article", spellcheck: "true" },
      transformPastedHTML: (html) => {
        const { html: clean, pictures: lost } = preparePaste(html)
        if (lost) setNote({ tone: "bad", text: `${lost === 1 ? "A picture was" : `${lost} pictures were`} left out: pictures from other places can't be copied in. Save them on your device and add them with the picture button.` })
        return clean
      },
      handlePaste: (_, event) => {
        const found = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"))
        const html = event.clipboardData?.getData("text/html") ?? ""
        // Word adds a photo of the text to the text itself; then the text is what was meant.
        if (!found.length || (html && new DOMParser().parseFromString(html, "text/html").body.textContent?.trim())) return false
        void files.current(found)
        return true
      },
      handleDrop: (view, event, _, moved) => {
        const found = [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"))
        if (moved || !found.length) return false
        event.preventDefault()
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        if (at !== undefined) editorRef.current?.commands.setTextSelection(at)
        void files.current(found)
        return true
      },
    },
  })
  editorRef.current = editor
  useEffect(() => void (editor && (editor.setEditable(canEdit, false), count(editor))), [editor, canEdit, count])

  /** Puts another text into the editor as one ordinary, undoable change. */
  const load = (a: Omit<Article, "slug"> & { slug?: string | null }, more: Pictures = {}, slug: string | null = now.current.meta.slug) => {
    now.current.pictures = { ...now.current.pictures, ...more }
    setPictures(now.current.pictures)
    const next = { ...metaOf(a), slug }
    now.current.meta = next
    setMeta(next)
    editor?.commands.setContent(cleanDoc(a.content), { emitUpdate: false })
    if (editor) count(editor)
  }

  // Leaving the page, by a link or for good: keep a copy first, then try to send.
  useEffect(() => {
    s.start()
    const leave = () => {
      keep()
      if (s.dirty && own && !s.conflict) void s.flush({ leaving: true })
    }
    const hidden = () => document.visibilityState === "hidden" && leave()
    const online = () => s.retry()
    const warn = (e: BeforeUnloadEvent) => s.dirty && (s.conflict || !own || !navigator.onLine) && e.preventDefault()
    window.addEventListener("pagehide", leave)
    document.addEventListener("visibilitychange", hidden)
    window.addEventListener("online", online)
    window.addEventListener("beforeunload", warn)
    return () => {
      window.removeEventListener("pagehide", leave)
      document.removeEventListener("visibilitychange", hidden)
      window.removeEventListener("online", online)
      window.removeEventListener("beforeunload", warn)
      leave()
      s.stop()
    }
  }, [keep, own, s])

  const saveNow = async (summary: string | null = null) => {
    setNote(null)
    const done = await s.flush({ manual: true, summary })
    if (done && !own) setNote({ tone: "ok", text: "Saved. The author is told, and the earlier text stays in the list of versions." })
    return done
  }
  const saveRef = useRef(saveNow)
  saveRef.current = saveNow
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && !e.altKey && e.key.toLowerCase() === "s" && !e.shiftKey) {
        e.preventDefault()
        if (now.current.canEdit) void saveRef.current()
      }
      if (mod && e.key.toLowerCase() === "h" && !e.shiftKey) {
        e.preventDefault()
        setPanel("find")
      }
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setPanel("link")
      }
      if (e.key === "Escape" && !document.querySelector("dialog[open]")) setFull(false)
    }
    window.addEventListener("keydown", keys)
    return () => window.removeEventListener("keydown", keys)
  }, [])

  // An answer of the server that needs the writer.
  useEffect(() => {
    if (save.phase !== "error") return
    if (/address is taken/.test(save.message ?? "") && now.current.meta.slug && now.current.meta.slug !== now.current.taken) {
      now.current.taken = now.current.meta.slug
      setTaken(now.current.taken)
      setSettings(true)
      touch()
    } else if (/sign in/i.test(save.message ?? "") && !asked.current) {
      asked.current = true
      ask(() => s.flush())
    }
  }, [save, ask, s, touch])

  const submit = async () => {
    setNote(null)
    if (await s.flush()) setOpen("submit")
  }
  const act = async (action: "withdraw") => {
    const result = await change(desk === "ai" ? "aiAct" : "act", { p_id: s.id!, p_action: action }).catch(() => null)
    if (!result?.ok) return setNote({ tone: "bad", text: result?.message ?? "Couldn't reach the server. Please try again." })
    arrived(result.data as State, "It is yours again. Nobody else can see it until you send it in.")
  }
  const arrived = (next: State, text: string) => {
    s.accept(next)
    newest.set(next.id, next.version)
    setState((old) => ({ ...old, ...next }))
    setNote({ tone: "ok", text })
  }

  const conflict = async (choice: "mine" | "theirs") => {
    const result = await latest(s.id!, desk).catch(() => null)
    if (!result?.ok) return setNote({ tone: "bad", text: result?.message ?? "Couldn't reach the server. Please try again." })
    const theirs = result.data as Editing
    if (choice === "theirs") {
      // Mine stays on this device and is offered once the page shows the newer text.
      keep()
      setCopy(readCopy(copies, s.id))
      load(theirs, theirs.pictures, theirs.slugAuto ? null : theirs.slug)
      s.discard(theirs.version)
    } else {
      s.resume(theirs.version)
      void s.flush({ manual: true, summary: "Kept over a newer version", keep: true })
    }
    newest.set(theirs.id, theirs.version)
    setState((old) => ({ ...old, ...theirs }))
    setSave({ phase: "idle" })
  }

  const restoreCopy = () => {
    if (!copy) return
    load(copy.article, {}, copy.article.slug)
    setCopy(null)
    s.touch()
    void s.flush({ manual: true, summary: "Brought back from this device", keep: true })
  }
  const restore = (r: Revision) => {
    load(r, r.pictures)
    s.touch()
    void saveNow(`Earlier version of ${r.at.slice(0, 10)}`)
  }

  const cover: Picture | null = meta.cover && pictures[meta.cover] ? { id: meta.cover, alt: meta.coverAlt, ...pictures[meta.cover] } : null
  const direct = own && (article ? article.direct : me.direct)
  const changed = !!state?.live && state.live.version !== state.version
  const category = choices.categories.find((c) => c.id === meta.category)
  const author = own ? { name: me.profile?.name ?? me.name ?? "", slug: me.profile?.slug ?? null } : { name: article!.author.name, slug: article!.author.slug }

  const shown = (): Shown => ({ ...meta, cover, category: category ? { slug: category.slug, name: category.name } : null, author: { ...author, headline: null, photo: null, verified: false }, title: meta.title || "Untitled", publishedAt: state?.live?.at ?? null, updatedAt: null, readingTime: Math.max(1, Math.round(counts.words / 200)), content: written.current, pictures })

  return (
    <div className={cn("bg-white font-inter", full ? "fixed inset-0 z-[60] overflow-y-auto" : "min-h-[calc(100dvh-4rem)]")}>
      <div className={cn("sticky z-30", full ? "top-0" : "top-16")}>
        <div className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-3 py-2 sm:px-4">
            <Link href={own ? at.mine : `/admin/blogs/${article!.id}`} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-stone-700 hover:underline">{own ? at.mineLabel : "Back to the review"}</Link>
            {state && <Pill>{STATUS[state.status]}</Pill>}
            <SaveLine save={save} dirty={s.dirty} manual={!own} />
            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Icon label={full ? "Leave full screen" : "Full screen"} on={full} onClick={() => setFull(!full)}>{full ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}</Icon>
              {state && <Icon label="Earlier versions" onClick={() => setOpen("history")}><HistoryIcon aria-hidden /></Icon>}
              <Icon label="Settings" on={settings} onClick={() => setSettings(!settings)}><Settings2 aria-hidden /></Icon>
              <Btn tone="plain" className="min-h-10 px-4" onClick={() => { if (editor) written.current = cleanDoc(editor.getJSON()); setMode(mode === "edit" ? "preview" : "edit") }}>{mode === "edit" ? <><Eye aria-hidden />Preview</> : <><Pencil aria-hidden />{canEdit ? "Edit" : "Back"}</>}</Btn>
              {canEdit && <Btn tone="plain" className="min-h-10 px-4" disabled={save.phase === "saving" || save.phase === "conflict"} onClick={() => (own ? void saveNow() : setOpen("note"))}>Save</Btn>}
              {own && (canEdit || state?.status === "approved") && <Btn className="min-h-10 px-4" disabled={save.phase === "conflict" || (state?.status === "published" && !changed && !s.dirty)} onClick={() => void submit()}>{direct || state?.status === "approved" ? (state?.live ? "Publish changes" : "Publish") : "Send for review"}</Btn>}
            </div>
          </div>
        </div>
        {mode === "edit" && canEdit && editor && <Toolbar editor={editor} panel={panel} setPanel={setPanel} onFiles={(f) => void addToText(f)} />}
      </div>

      <div className="mx-auto max-w-3xl space-y-3 px-4 pt-4 empty:hidden sm:px-6">
        {uploads > 0 && <p role="status" className="flex items-center gap-2 text-sm text-stone-600"><Loader2 className="size-4 animate-spin" aria-hidden />Adding {uploads === 1 ? "a picture" : `${uploads} pictures`}…</p>}
        {note && <p role={note.tone === "bad" ? "alert" : "status"} className={cn("rounded-xl border px-4 py-3 text-sm", note.tone === "bad" ? "border-red-200 bg-red-50 text-red-900" : "border-emerald-200 bg-emerald-50 text-emerald-950")}>{note.text}{note.tone === "ok" && state?.live && state.status === "published" && <> <Link className={LINK} href={at.article(state.live.slug)}>See the article</Link></>}</p>}
        {!own && <Notice>You are changing an article by {article!.author.name}. Nothing is saved until you press Save; the author&apos;s own text stays in the list of versions and the author is told.</Notice>}
        {copy && canEdit && (
          <Notice>
            <p>This device has text from <When at={new Date(copy.at).toISOString()} time /> that didn&apos;t reach the server{copy.article.title ? <> (“{copy.article.title}”)</> : null}.{state && copy.version < state.version ? " The article was changed after that; its present text stays in the list of versions." : ""}</p>
            <div className="mt-3 flex flex-wrap gap-2"><Btn onClick={restoreCopy}>Bring it back</Btn><Btn tone="plain" onClick={() => (dropCopy(copies, s.id), setCopy(null))}>Forget it</Btn></div>
          </Notice>
        )}
        {own && article?.reviews[0]?.feedback && ["revision", "rejected", "unpublished"].includes(state!.status) && <Notice><p className="font-semibold">From the editors, <When at={article.reviews[0].at} /></p><p className="mt-1 whitespace-pre-wrap">{article.reviews[0].feedback}</p></Notice>}
        {own && state && !canEdit && (
          <Notice>
            <p>{state.deleted ? "This article is in the trash. Restore it on your articles page to go on writing." : state.status === "archived" ? "This article is archived. Take it out of the archive on your articles page to go on writing." : state.status === "scheduled" ? <>It will be published on <When at={state.scheduledAt!} time />.</> : state.status === "approved" ? "The editors accepted it. You can publish it now or choose a date." : "The editors have it. You can't change it while it waits."}</p>
            {["submitted", "review", "approved", "scheduled"].includes(state.status) && <Btn tone="plain" className="mt-3" onClick={() => void act("withdraw")}>Take it back to change it</Btn>}
          </Notice>
        )}
        {own && changed && canEdit && state!.live && <p className="text-sm text-stone-600">Readers still see the <Link href={at.article(state!.live.slug)} className={LINK}>published version</Link>. Your changes stay private until you publish them.</p>}
      </div>

      <div className="mx-auto flex max-w-6xl justify-center">
        <div className="w-full min-w-0 max-w-3xl px-4 pb-24 pt-8 sm:px-6">
          {mode === "preview" && (desk === "ai" ? <AiArticle preview article={shown()} /> : <ArticleView article={shown()} />)}
          {/* The editor stays alive behind the preview, with its undo steps. */}
          <div hidden={mode === "preview"}>
            <Line label="Title" value={meta.title} max={200} disabled={!canEdit} onChange={(title) => set({ title })} onEnter={() => document.getElementById("blog-subtitle")?.focus()} className="font-playfair text-4xl font-semibold leading-tight tracking-tight text-stone-900 sm:text-5xl" />
            <Line id="blog-subtitle" label="Subtitle (optional)" value={meta.subtitle} max={300} disabled={!canEdit} onChange={(subtitle) => set({ subtitle })} onEnter={() => editor?.commands.focus("start")} className="mt-3 text-xl leading-relaxed text-stone-600" />
            <div className="mt-8"><EditorContent editor={editor} /></div>
          </div>
        </div>
        {settings && (
          <aside aria-label="Settings of the article" className={cn("z-20 bg-white max-lg:fixed max-lg:inset-0 max-lg:overflow-y-auto lg:sticky lg:w-80 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:border-l lg:border-stone-200", full ? "max-lg:z-[70] lg:top-28 lg:max-h-[calc(100dvh-7rem)]" : "max-lg:z-[70] lg:top-56 lg:max-h-[calc(100dvh-14rem)] xl:top-44 xl:max-h-[calc(100dvh-11rem)]")}>
            <div className="flex items-center justify-between px-5 py-3"><h2 className="font-playfair text-lg font-semibold">Settings</h2><Btn tone="plain" className="min-h-10 px-4" onClick={() => setSettings(false)}>Done</Btn></div>
            <fieldset disabled={!canEdit} className="min-w-0"><Settings desk={desk} meta={meta} set={set} choices={choices} address={state?.slug ?? ""} taken={taken} cover={cover} busy={uploads > 0} onCover={(f) => void addFiles([f], (p) => set({ cover: p.id, coverAlt: "" }))} /></fieldset>
          </aside>
        )}
      </div>

      {mode === "edit" && (
        <p className="sticky bottom-0 border-t border-stone-200 bg-white/95 px-4 py-2 text-center text-xs text-stone-600 backdrop-blur">
          {counts.words} words · {counts.characters} characters · {Math.max(1, Math.round(counts.words / 200))} min read
        </p>
      )}

      {signIn}
      {open === "history" && <History id={s.id!} desk={desk} onClose={() => setOpen(null)} onRestore={canEdit ? restore : undefined} />}
      {open === "submit" && (
        <Submit desk={desk} meta={meta} words={counts.words} missingAlt={counts.missingAlt} id={s.id!} version={() => s.version} direct={direct} approved={state?.status === "approved"} live={!!state?.live && Date.parse(state.live.at) <= Date.now()} onClose={() => setOpen(null)}
          onDone={(next) => (setOpen(null), arrived(next, next.status === "published" ? "Published. Everyone can read it now." : next.status === "scheduled" ? "The date is set." : "Sent. The editors will look at it."), router.prefetch(at.mine))} />
      )}
      {open === "note" && <StaffNote onClose={() => setOpen(null)} onSave={(text) => (setOpen(null), void saveNow(text))} />}
      {save.phase === "conflict" && (
        <Dialog title="Changed somewhere else" onClose={() => {}}>
          <p className="text-sm text-stone-700">This article was saved in another window, on another device or by an editor after you opened it here. Nothing was overwritten. Which text do you want to go on with? The other one isn&apos;t lost.</p>
          <div className="flex flex-wrap justify-end gap-2"><Btn tone="plain" onClick={() => void conflict("theirs")}>The newer text</Btn><Btn onClick={() => void conflict("mine")}>The text in this window</Btn></div>
        </Dialog>
      )}
    </div>
  )
}

function StaffNote({ onClose, onSave }: { onClose: () => void; onSave: (text: string | null) => void }) {
  const [text, setText] = useState("")
  return (
    <Dialog title="Save changes to this article" onClose={onClose}>
      <label className="block text-sm font-medium text-stone-800">What you changed, for the author<textarea rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} className="mt-1.5 w-full rounded-xl border border-stone-300 p-3 text-sm" /></label>
      <div className="flex justify-end"><Btn onClick={() => onSave(text.trim() || null)}>Save</Btn></div>
    </Dialog>
  )
}

const Notice = ({ children }: { children: React.ReactNode }) => <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-stone-900">{children}</div>
const Icon = ({ label, on, onClick, children }: { label: string; on?: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button type="button" aria-label={label} title={label} aria-pressed={on} onClick={onClick} className={cn("grid size-10 place-items-center rounded-full text-stone-700 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 [&_svg]:size-4.5", on && "bg-stone-100")}>{children}</button>
)

/** Saved, saving or not: always in words, and read aloud only when something is wrong. */
function SaveLine({ save, dirty, manual }: { save: SaveState; dirty: boolean; manual: boolean }) {
  const [icon, text] = {
    idle: [null, ""], dirty: [null, manual ? "Not saved yet" : "Writing…"], saving: [<Loader2 key="i" className="size-4 animate-spin" aria-hidden />, "Saving…"], saved: [<Check key="i" className="size-4 text-emerald-700" aria-hidden />, "Saved"],
    error: [<CloudOff key="i" className="size-4" aria-hidden />, "Not saved"], conflict: [<AlertTriangle key="i" className="size-4" aria-hidden />, "Changed somewhere else"],
  }[save.phase]
  return (
    <span data-save={save.phase} data-dirty={dirty} role={save.phase === "error" ? "alert" : undefined} className={cn("flex min-w-0 items-center gap-1.5 text-sm", save.phase === "error" || save.phase === "conflict" ? "font-medium text-red-800" : "text-stone-600")}>
      {icon}{text}{save.phase === "error" && save.message ? <span className="font-normal">: {save.message}</span> : null}
    </span>
  )
}

/** A line of text that grows as it is written. */
function Line({ label, value, max, disabled, onChange, onEnter, className, id }: { label: string; value: string; max: number; disabled: boolean; onChange: (v: string) => void; onEnter: () => void; className: string; id?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => ((el.style.height = "0"), (el.style.height = `${el.scrollHeight}px`))
    fit()
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [value])
  return (
    <textarea ref={ref} id={id} rows={1} value={value} maxLength={max} disabled={disabled} aria-label={label} placeholder={label} onChange={(e) => onChange(e.target.value.replace(/\n/g, " "))}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter() } }}
      className={cn("block w-full resize-none overflow-hidden border-0 bg-transparent p-0 placeholder:text-stone-400 focus:outline-none focus:ring-0 disabled:opacity-100", className)} />
  )
}
