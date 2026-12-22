"use client"

import { useCallback, useEffect, useId, useRef, useState } from "react"
import { X } from "lucide-react"
import { cn } from "@/lib/utils"
import { LoginForm, SignUpForm } from "./auth-forms"
import { useAuth } from "./auth-provider"
import { OAuthButtons } from "./oauth-buttons"
import { useTr } from "@/lib/i18n"

type Props = {
  open: boolean
  /** Closed without signing in. */
  onClose: () => void
  /** Signed in here, or in another tab through the confirmation email. Called once per opening. */
  onSignedIn: () => void
  /** A confirmation email was sent: keep whatever must survive until its link is opened. */
  onConfirmSent?: () => void
  /** Where the link in the confirmation email leads. */
  next: string
  /** Words for the sign-in view when the visitor is not waiting for a Kundli. */
  title?: string
  text?: string
}

/** Sign in or create an account without leaving the page, so what was typed there stays put. */
export function SignInDialog({ open, onClose, onSignedIn, onConfirmSent, next, title = "Sign in to see your Kundli", text = "Your birth details are kept. We'll continue as soon as you're signed in." }: Props) {
  const tr = useTr()
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const { status, refresh } = useAuth()
  const [mode, setMode] = useState<"signin" | "signup">("signin")
  // The forms mount on first use and then stay, so closing can fade out with its content.
  const [used, setUsed] = useState(false)
  const done = useRef(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open) {
      done.current = false
      setUsed(true)
      if (!dialog.open) dialog.showModal()
      const overflow = document.body.style.overflow
      document.body.style.overflow = "hidden"
      return () => {
        document.body.style.overflow = overflow
      }
    }
    if (dialog.open) dialog.close()
  }, [open])

  // Start at the first field; on touch screens at the title, so the keyboard doesn't jump up.
  useEffect(() => {
    if (!open || !used) return
    const touch = window.matchMedia("(pointer: coarse)").matches
    ref.current?.querySelector<HTMLElement>(touch ? "h2" : "input:not([type=hidden])")?.focus()
  }, [open, used, mode])

  const finish = useCallback(() => {
    if (done.current) return
    done.current = true
    void refresh()
    onSignedIn()
  }, [refresh, onSignedIn])

  // Signing in elsewhere (the email link opens a new tab) counts too. Only a change does: the
  // status can still say "signed-in" for a moment after the server has refused the session.
  const before = useRef(status)
  useEffect(() => {
    const was = before.current
    before.current = status
    if (open && was !== "signed-in" && status === "signed-in") finish()
  }, [status, open, finish])

  const tab = (value: typeof mode, label: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      onClick={() => setMode(value)}
      className={cn(
        "h-10 flex-1 rounded-xl text-sm font-medium outline-none transition-[background-color,color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-amber-500",
        mode === value ? "bg-white text-stone-900 shadow-[0_1px_3px_rgba(68,50,10,0.18)]" : "text-stone-700 hover:text-stone-950",
      )}
    >
      {tr(label)}
    </button>
  )

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className={cn(
        "m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[26rem] overflow-y-auto overscroll-contain rounded-[28px] border border-white/80 bg-transparent bg-gradient-to-br from-white/80 via-white/60 to-amber-50/70 p-0 font-inter text-stone-900 backdrop-blur-2xl backdrop-saturate-150",
        "shadow-[inset_0_1px_0_#fff,0_40px_90px_-30px_rgba(90,55,10,0.55)]",
        "backdrop:bg-stone-900/20 backdrop:opacity-0 backdrop:backdrop-blur-md backdrop:transition-[opacity,overlay,display] backdrop:transition-discrete backdrop:duration-300 open:backdrop:opacity-100 starting:open:backdrop:opacity-0",
        "translate-y-3 scale-[0.97] opacity-0 transition-[opacity,translate,scale,overlay,display] transition-discrete duration-300 ease-out open:translate-y-0 open:scale-100 open:opacity-100 starting:open:translate-y-3 starting:open:scale-[0.97] starting:open:opacity-0",
        "motion-reduce:transition-none motion-reduce:backdrop:transition-none",
      )}
    >
      <div className="relative p-6 sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label={tr("Close")}
          className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-stone-600 outline-none transition-colors hover:bg-white/80 hover:text-stone-950 focus-visible:ring-2 focus-visible:ring-amber-500"
        >
          <X className="h-5 w-5" aria-hidden />
        </button>
        <h2 id={`${id}-title`} tabIndex={-1} className="pr-10 outline-none font-playfair text-2xl leading-tight">
          {mode === "signin" ? tr(title) : tr("Create your free account")}
        </h2>
        <p id={`${id}-text`} className="mt-2 text-sm text-stone-700">
          {tr(text)}
        </p>
        <div className="my-5 flex gap-1 rounded-2xl bg-stone-900/[0.06] p-1">
          {tab("signin", "Sign in")}
          {tab("signup", "Create account")}
        </div>
        {used && (
          <div key={mode} className="motion-safe:animate-[rise_.3s_ease-out_both]">
            <OAuthButtons next={next} onSignedIn={finish} onLeave={onConfirmSent} />
            {mode === "signin" ? <LoginForm next={next} onSignedIn={finish} /> : <SignUpForm next={next} onSignedIn={finish} onConfirmSent={onConfirmSent} onSwitch={() => setMode("signin")} />}
          </div>
        )}
      </div>
    </dialog>
  )
}
