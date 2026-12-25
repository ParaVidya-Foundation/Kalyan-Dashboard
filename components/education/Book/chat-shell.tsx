"use client";

import type { ReactNode, Ref } from "react";
import { m as motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** The gradient window around every book and scripture chat. */
export function ChatShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section
      className="relative mx-auto w-full bg-gradient-to-br from-[#ff8dc7] via-[#a48eff] to-[#3fcaff] p-[2px] shadow-[0_10px_40px_rgba(0,0,0,0.12)] overflow-hidden"
      style={{
        WebkitMaskImage: "linear-gradient(to bottom, black 90%, transparent 100%)",
        maskImage: "linear-gradient(to bottom, black 90%, transparent 100%)",
      }}
    >
      <div className={cn("bg-white/60 backdrop-blur-2xl p-5 sm:p-8 md:p-10 font-[Inter] text-gray-800", className)}>{children}</div>
      <motion.div
        className="pointer-events-none absolute -top-20 -left-20 h-72 w-72 bg-gradient-to-tr from-[#ff9ae0] via-[#a38bff] to-[#3ccaff] rounded-full blur-3xl opacity-40"
        animate={{ x: [0, 40, 0], y: [0, 20, 0] }}
        transition={{ repeat: Infinity, duration: 8, ease: "easeInOut" }}
      />
    </section>
  );
}

/** The scrolling list of messages. */
export function ChatLog({ children, busy, className, ref }: { children: ReactNode; busy: boolean; className?: string; ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} role="log" aria-busy={busy} className={cn("relative h-[70dvh] min-h-72 overflow-y-auto lg:h-[calc(100dvh-16rem)] rounded-2xl bg-white/70 p-4 sm:p-6 flex flex-col gap-4 scroll-smooth", className)}>
      {children}
    </div>
  );
}

const SIDE = { assistant: "bg-white/90 text-gray-800 ring-1 ring-black/5", user: "bg-gradient-to-r from-fuchsia-600 via-pink-500 to-orange-400 text-white font-medium shadow-md" };

export function Bubble({ role, children, className }: { role: keyof typeof SIDE; children: ReactNode; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className={cn("flex", role === "user" ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[80%] whitespace-pre-line break-words rounded-2xl px-4 py-3 text-[15px] leading-relaxed shadow-sm transition-all", SIDE[role], className)}>{children}</div>
    </motion.div>
  );
}
