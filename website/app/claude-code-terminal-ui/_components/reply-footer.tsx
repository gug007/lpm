"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Reply, Square, Volume2, X } from "lucide-react";
import { filesTotal, replyText, type ChatSession, type Turn } from "./session-chat";

const FLASH_MS = 1600;

const ICON_BUTTON =
  "flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50";

const COPY_STATE = {
  done: { Icon: Check, label: "Copied", tone: "text-[#86efac]" },
  failed: { Icon: X, label: "Couldn't copy", tone: "text-[#fca5a5]" },
};

// Under a finished reply, as the app draws it: Copy, Read aloud and Quote in
// reply, then how long the turn worked, the files it changed (which open
// their list), the model and level, and when it came.
export function ReplyFooter({
  turn,
  session,
  filesOpen,
  onFiles,
  onQuote,
}: {
  turn: Turn;
  session: ChatSession;
  filesOpen: boolean;
  onFiles: () => void;
  onQuote: (text: string) => void;
}) {
  const [copied, setCopied] = useState<keyof typeof COPY_STATE | null>(null);
  const [reading, setReading] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const { worked, files, at } = turn;
  const { added, removed } = filesTotal(files);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      window.speechSynthesis?.cancel();
    },
    [],
  );

  const copy = async () => {
    let ok = true;
    try {
      await navigator.clipboard.writeText(replyText(turn.reply));
    } catch {
      ok = false;
    }
    setCopied(ok ? "done" : "failed");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), FLASH_MS);
  };

  const readAloud = () => {
    const speech = window.speechSynthesis;
    if (!speech) return;
    speech.cancel();
    if (reading) {
      setReading(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(replyText(turn.reply));
    utterance.onend = () => setReading(false);
    utterance.onerror = () => setReading(false);
    speech.speak(utterance);
    setReading(true);
  };

  const state = copied && COPY_STATE[copied];
  const CopyIcon = state ? state.Icon : Copy;
  const copyTone = state ? state.tone : "text-[#b3b3b3] hover:text-[#e5e5e5]";
  const copyLabel = state ? state.label : "Copy";

  return (
    <div className="-ml-1.5 flex min-w-0 items-center gap-2">
      <div className="flex shrink-0 items-center">
        <button type="button" onClick={copy} aria-label={copyLabel} title={copyLabel} className={`${ICON_BUTTON} ${copyTone}`}>
          <CopyIcon className="h-[13px] w-[13px]" aria-hidden />
        </button>
        <button
          type="button"
          onClick={readAloud}
          aria-pressed={reading}
          aria-label={reading ? "Stop reading" : "Read aloud"}
          title={reading ? "Stop reading" : "Read aloud"}
          className={`${ICON_BUTTON} ${reading ? "text-[#60a5fa]" : "text-[#919191] hover:text-[#e5e5e5]"}`}
        >
          {reading ? <Square className="h-3 w-3" aria-hidden /> : <Volume2 className="h-[13px] w-[13px]" aria-hidden />}
        </button>
        <button
          type="button"
          onClick={() => onQuote(replyText(turn.reply))}
          aria-label="Quote in reply"
          title="Quote in reply"
          className={`${ICON_BUTTON} text-[#919191] hover:text-[#e5e5e5]`}
        >
          <Reply className="h-[13px] w-[13px]" aria-hidden />
        </button>
        <span role="status" className="text-[11.5px] [&:not(:empty)]:ml-1">
          {state && <span className={state.tone}>{state.label}</span>}
        </span>
      </div>
      <p className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11.5px] text-[#919191]">
        <span className="shrink-0">Worked {worked}</span>
        <span aria-hidden>·</span>
        <button
          type="button"
          aria-expanded={filesOpen}
          onClick={onFiles}
          className="-mx-1 flex h-5 shrink-0 items-center gap-1 rounded px-1 hover:bg-white/[0.07] hover:text-[#e5e5e5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        >
          {files.length} files
          <span className="text-[#4ade80]">+{added}</span>
          {removed > 0 && <span className="text-[#f87171]">−{removed}</span>}
          <ChevronDown className={`h-[11px] w-[11px] ${filesOpen ? "rotate-180" : ""}`} aria-hidden />
        </button>
        <span aria-hidden className="max-[420px]:hidden">
          ·
        </span>
        <span className="min-w-0 truncate max-[420px]:hidden">
          {session.model} · {session.effort}
        </span>
        <span aria-hidden>·</span>
        <span className="shrink-0">{at}</span>
      </p>
    </div>
  );
}
