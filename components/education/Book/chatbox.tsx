"use client";

import React, { useState } from "react";
import { MAX_QUESTION } from "@/lib/books/types";

type ChatBoxProps = {
  onSend: (text: string) => void;
  placeholder?: string;
  initialValue?: string;
  disabled?: boolean;
  /** While an answer is being written, the button stops it. */
  onStop?: () => void;
  labels?: { question: string; send: string; stop: string };
};

const ChatBox: React.FC<ChatBoxProps> = ({ onSend, placeholder = "What are special lagnas?", initialValue = "", disabled = false, onStop, labels = { question: "Your question", send: "Send", stop: "Stop" } }) => {
  const [value, setValue] = useState(initialValue);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setValue("");
  };

  return (
    <form onSubmit={handleSubmit} className="relative flex w-full items-center gap-3 rounded-2xl border border-white/20 bg-white/20 px-3 py-2 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
      <input
        className="w-full flex-1 bg-transparent px-2 py-3 text-[15px] text-gray-900 placeholder:text-gray-600 outline-none"
        placeholder={placeholder}
        aria-label={labels.question}
        maxLength={MAX_QUESTION}
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type={onStop ? "button" : "submit"}
        onClick={onStop}
        disabled={disabled && !onStop}
        className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-r from-fuchsia-500 to-rose-400 text-white shadow-md transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-50"
        aria-label={onStop ? labels.stop : labels.send}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          {onStop ? <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /> : <path d="M3.4 20.6 21 12 3.4 3.4l3.2 7.2 7.2 1.4-7.2 1.4-3.2 7.2Z" fill="currentColor" />}
        </svg>
      </button>
    </form>
  );
};

export default ChatBox;
