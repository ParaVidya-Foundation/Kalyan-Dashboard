"use client";

import React, { useCallback, useRef, useState, useEffect } from "react";
import { m as motion } from "framer-motion";
import dynamic from "next/dynamic";
import ChatBox from "./chatbox";
import { SignInDialog } from "@/components/auth/sign-in-dialog";
import { SUBJECT_IDS, SUBJECTS, type Subject } from "@/lib/books/subjects";
import type { BookSource } from "@/lib/books/types";
import { booksService } from "@/lib/services/books-service";
import { ApiError } from "@/lib/services/http";

// Lazy-load react-markdown for performance
const ReactMarkdown = dynamic(() => import("react-markdown"), { ssr: false });
import remarkGfm from "remark-gfm";

type Message = {
  id: string;
  role: "assistant" | "user";
  content: string;
  sources?: BookSource[];
  followUps?: string[];
};

type ChatProps = {
  /** The book to ask. Left out, every book in the library is searched. */
  book?: { slug: string; title: string };
  initialQuestion?: string;
  /** Search only books on this subject at first. */
  initialSubject?: Subject;
};

/** The open conversation is remembered for this tab, so a reload does not lose it. */
const storageKey = (slug: string | undefined) => `kalyan:book-chat:${slug ?? "all"}`;

const Chat: React.FC<ChatProps> = ({ book, initialQuestion, initialSubject }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "intro",
      role: "assistant",
      content: book
        ? `Hi 👋 I'm your AI teacher for **${book.title}**. Ask any questions about this book. 🤔`
        : "Hi 👋 I'm your AI teacher for the books in this library. Ask any question, and I'll answer from the books and show where I found it. 🤔",
    },
  ]);
  const [busy, setBusy] = useState(false);
  /** A question waiting for the reader to sign in. */
  const [waiting, setWaiting] = useState<string | null>(null);
  const conversationId = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const slug = book?.slug;
  const [subject, setSubject] = useState<Subject | "">(book ? "" : (initialSubject ?? ""));
  /** Subjects that at least one book covers. */
  const [subjects, setSubjects] = useState<Subject[]>([]);
  useEffect(() => {
    if (book) return;
    let on = true;
    booksService.list().then(
      (books) => on && setSubjects(SUBJECT_IDS.filter((id) => books.some((b) => b.subjects.includes(id)))),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [book]);

  const add = (message: Omit<Message, "id">) => setMessages((prev) => [...prev, { id: crypto.randomUUID(), ...message }]);

  useEffect(() => {
    const controller = new AbortController();
    const saved = sessionStorage.getItem(storageKey(slug));
    if (saved) {
      booksService
        .conversation(saved, controller.signal)
        .then(({ messages: earlier }) => {
          // A question asked while this was loading has started a new conversation.
          if (conversationId.current || abort.current) return;
          conversationId.current = saved;
          setMessages((prev) => [...prev, ...earlier.map((m, i) => ({ id: `${saved}-${i}`, ...m }))]);
        })
        .catch((error) => {
          if (error instanceof ApiError && error.status < 500) sessionStorage.removeItem(storageKey(slug));
        });
    }
    return () => {
      controller.abort();
      abort.current?.abort();
    };
  }, [slug]);

  const containerRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to bottom on new message
  useEffect(() => {
    const el = containerRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, busy]);

  const ask = useCallback(
    async (question: string) => {
      const controller = new AbortController();
      abort.current = controller;
      setBusy(true);
      try {
        const answer = await booksService.ask({ question, book: slug, subject: subject || null, conversationId: conversationId.current }, controller.signal);
        conversationId.current = answer.conversationId;
        if (answer.conversationId) sessionStorage.setItem(storageKey(slug), answer.conversationId);
        add({ role: "assistant", content: answer.answer, sources: answer.sources, followUps: answer.followUps });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 401) return setWaiting(question);
        if (error instanceof ApiError && error.status === 404) {
          // The conversation was deleted elsewhere; the next question starts a new one.
          conversationId.current = null;
          sessionStorage.removeItem(storageKey(slug));
        }
        add({ role: "assistant", content: error instanceof ApiError ? error.message : "I couldn't reach the server. Please check your connection and try again." });
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    },
    [slug, subject],
  );

  const handleSend = (newMessage: string) => {
    if (!newMessage.trim() || busy) return;
    add({ role: "user", content: newMessage });
    void ask(newMessage);
  };

  const signedIn = useCallback(() => {
    if (waiting) void ask(waiting);
    setWaiting(null);
  }, [waiting, ask]);

  const cancelSignIn = () => {
    setWaiting(null);
    add({ role: "assistant", content: "Please sign in to ask the books a question. It's free." });
  };

  return (
    <section
      className="relative mx-auto w-full bg-gradient-to-br from-[#ff8dc7] via-[#a48eff] to-[#3fcaff] p-[2px] shadow-[0_10px_40px_rgba(0,0,0,0.12)] overflow-hidden"
      style={{
        WebkitMaskImage:
          "linear-gradient(to bottom, black 90%, transparent 100%)",
        maskImage: "linear-gradient(to bottom, black 90%, transparent 100%)",
      }}
    >
      {/* Glassmorphic Chat Container */}
      <div className="bg-white/60 backdrop-blur-2xl p-5 sm:p-8 md:p-10 font-[Inter] text-gray-800">
        <div
          ref={containerRef}
          role="log"
          aria-busy={busy}
          className="h-[70dvh] min-h-72 overflow-y-auto lg:h-[calc(100dvh-16rem)] rounded-2xl bg-white/70 p-4 sm:p-6 flex flex-col gap-4 scroll-smooth"
        >
          {messages.map((msg, index) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className={`flex ${
                msg.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[80%] whitespace-pre-line break-words rounded-2xl px-4 py-3 text-[15px] leading-relaxed shadow-sm transition-all ${
                  msg.role === "assistant"
                    ? "bg-white/90 text-gray-800 ring-1 ring-black/5"
                    : "bg-gradient-to-r from-fuchsia-600 via-pink-500 to-orange-400 text-white font-medium shadow-md"
                }`}
              >
                {/* Render Markdown safely */}
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  // Answers never need links or pictures, and a book could try to add some.
                  disallowedElements={["a", "img"]}
                  unwrapDisallowed
                  components={{
                    strong: ({ children }) => (
                      <strong className="font-semibold text-gray-900">
                        {children}
                      </strong>
                    ),
                    em: ({ children }) => (
                      <em className="italic text-gray-700">{children}</em>
                    ),
                    ul: ({ children }) => (
                      <ul className="list-disc ml-5 space-y-1">{children}</ul>
                    ),
                    li: ({ children }) => (
                      <li className="text-gray-800">{children}</li>
                    ),
                    p: ({ children }) => (
                      <p className="mb-2 last:mb-0">{children}</p>
                    ),
                  }}
                >
                  {msg.content}
                </ReactMarkdown>
                {!!msg.sources?.length && (
                  <div className="mt-3 whitespace-normal border-t border-black/5 pt-3 text-[13px] text-gray-600">
                    <p className="mb-2">The text above is an AI explanation. These are the words of the books:</p>
                    <ol aria-label="Sources" className="space-y-2">
                      {msg.sources.map((s) => (
                        <li key={s.n}>
                          <span className="font-medium text-gray-800">
                            [{s.n}] {[s.title, s.chapter, s.page].filter(Boolean).join(", ")}
                          </span>
                          <q className="block italic">{s.excerpt}</q>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {!busy && index === messages.length - 1 && !!msg.followUps?.length && (
                  <div className="mt-3 flex flex-wrap gap-2 whitespace-normal">
                    {msg.followUps.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => handleSend(q)}
                        className="rounded-xl bg-white px-3 py-1.5 text-left text-[13px] text-gray-700 ring-1 ring-black/10 transition-colors hover:text-fuchsia-700 hover:ring-fuchsia-300"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          ))}
          {busy && (
            <div className="flex justify-start">
              <p role="status" className="animate-pulse rounded-2xl bg-white/90 px-4 py-3 text-[15px] text-gray-500 shadow-sm ring-1 ring-black/5">
                Searching the {book ? "book" : "books"}…
              </p>
            </div>
          )}
        </div>

        {/* Input Box */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-5"
        >
          {(subjects.length > 1 || subject) && (
            <label className="mb-3 flex flex-wrap items-center gap-2 text-sm text-gray-800">
              Search books on
              <select value={subject} onChange={(e) => setSubject(e.target.value as Subject | "")} className="min-h-11 rounded-xl border border-gray-300 bg-white px-3 text-base sm:text-sm">
                <option value="">every subject</option>
                {SUBJECT_IDS.filter((id) => subjects.includes(id) || id === subject).map((id) => <option key={id} value={id}>{SUBJECTS[id]}</option>)}
              </select>
            </label>
          )}
          <ChatBox onSend={handleSend} disabled={busy} initialValue={initialQuestion} placeholder={book ? "Ask a question about this book" : undefined} />
        </motion.div>
      </div>

      <SignInDialog
        open={waiting !== null}
        onClose={cancelSignIn}
        onSignedIn={signedIn}
        next={`/education/chat${slug ? `?book=${slug}` : ""}`}
        title="Sign in to ask the books"
        text="Your question is kept. We'll answer it as soon as you're signed in."
      />

      {/* Floating background gradient animation */}
      <motion.div
        className="absolute -top-20 -left-20 h-72 w-72 bg-gradient-to-tr from-[#ff9ae0] via-[#a38bff] to-[#3ccaff] rounded-full blur-3xl opacity-40"
        animate={{
          x: [0, 40, 0],
          y: [0, 20, 0],
        }}
        transition={{
          repeat: Infinity,
          duration: 8,
          ease: "easeInOut",
        }}
      />
    </section>
  );
};

export default Chat;
