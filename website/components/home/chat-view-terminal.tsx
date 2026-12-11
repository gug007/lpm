import { memo } from "react";
import { TERMINAL_TURNS, type Kind, type Tone } from "@/components/home/chat-view-data";
import { ChatViewWindow } from "@/components/home/chat-view-window";

type Props = {
  draft: string;
  turn1: number;
  turn2: number;
  busy: boolean;
};

const TONE: Record<Tone, string> = {
  dim: "text-[#8a8a8a]",
  ok: "text-[#4ade80]",
  bad: "text-[#f87171]",
  bright: "text-[#f5f5f5]",
};

// Hanging indents, so a line the window wraps continues where Claude Code's would.
const KIND: Record<Kind, string> = {
  head: "pl-[2ch] -indent-[2ch]",
  result: "pl-[5ch] -indent-[3ch]",
  detail: "pl-[5ch]",
};

const MONO = "font-mono text-[11px] leading-[1.55] sm:text-xs";

export const ChatViewTerminal = memo(function ChatViewTerminal({ draft, turn1, turn2, busy }: Props) {
  const lines = [
    ...TERMINAL_TURNS[0].slice(0, turn1 + 1).flat(),
    ...TERMINAL_TURNS[1].slice(0, turn2 + 1).flat(),
  ];
  return (
    <ChatViewWindow view="terminal">
      <div className={`flex min-h-0 flex-1 flex-col justify-end overflow-hidden px-3.5 pb-2.5 pt-3 ${MONO}`}>
        {lines.map((line, i) => (
          <div key={i} className={`min-h-[1.55em] whitespace-pre-wrap ${line ? KIND[line.kind] : ""}`}>
            {line?.segs.map(([text, tone], j) => (
              <span key={j} className={tone && TONE[tone]}>
                {text}
              </span>
            ))}
          </div>
        ))}
        {busy && (
          <div className="mt-[1.55em] min-h-[1.55em]">
            <span className="text-[#d97757]">✻ Working…</span>
            <span className="text-[#8a8a8a]"> (esc to interrupt)</span>
          </div>
        )}
      </div>
      <div className={`mx-3 mb-3 shrink-0 whitespace-pre-wrap break-words rounded-lg border border-[#3a3a3a] px-2.5 py-1 ${MONO}`}>
        <span className="text-[#8a8a8a]">{"> "}</span>
        {draft}
        <span className="inline-block h-3.5 w-[7px] translate-y-0.5 bg-[#8a8a8a]" />
      </div>
    </ChatViewWindow>
  );
});
