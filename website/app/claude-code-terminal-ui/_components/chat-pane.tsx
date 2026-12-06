"use client";

import { useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import { ChatTurn } from "./chat-turn";
import type { ChatSession } from "./session-chat";

// lpm's chat view of the session: its turns, newest at the bottom, and the
// message box. The box is a picture of the real one, so sending points to the
// live demo further down, where a prompt does reach an agent.
export function ChatPane({ session }: { session: ChatSession }) {
  const [quote, setQuote] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  const quoteReply = (text: string) => {
    setQuote(text);
    field.current?.focus();
  };

  return (
    <>
      <div
        role="region"
        aria-label={`${session.name} chat`}
        tabIndex={0}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain focus-visible:outline-none"
      >
        <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6 px-4 pt-4 pb-2 sm:px-5">
          {session.turns.map((turn) => (
            <ChatTurn key={turn.prompt} turn={turn} session={session} onQuote={quoteReply} />
          ))}
        </div>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSent(true);
        }}
        className="mx-auto w-full max-w-[640px] shrink-0 px-4 pt-1.5 pb-3.5 sm:px-5"
      >
        {sent && (
          <p role="status" className="mb-2 text-[12px] leading-snug text-[#b3b3b3]">
            This window is a picture of lpm.{" "}
            <a href="#demo" className="font-medium text-[#e5e5e5] underline underline-offset-2">
              Send a real prompt in the live demo
            </a>
            .
          </p>
        )}
        <div className="rounded-[14px] border border-[#2e2e2e] bg-[#242424]">
          {quote && (
            <div className="mx-2 mt-2 flex items-start gap-2 rounded-lg bg-[#2c2c2c] px-2.5 py-1.5 text-[12px] text-[#b3b3b3]">
              <span className="min-w-0 flex-1 truncate border-l-2 border-[#5c5c5c] pl-2">{quote}</span>
              <button
                type="button"
                onClick={() => setQuote(null)}
                aria-label="Remove quote"
                className="shrink-0 rounded text-[#919191] hover:text-[#e5e5e5]"
              >
                <X className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          )}
          <div className="flex items-center gap-2 py-2 pr-2 pl-3.5">
            <input
              ref={field}
              type="text"
              aria-label="Message"
              placeholder={`Message ${session.name}…`}
              className="min-w-0 flex-1 bg-transparent text-[14px] text-[#e5e5e5] placeholder:text-[#7a7a7a] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e5e5e5] text-[#1a1a1a] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            >
              <ArrowUp className="h-[15px] w-[15px]" strokeWidth={2.25} aria-hidden />
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
