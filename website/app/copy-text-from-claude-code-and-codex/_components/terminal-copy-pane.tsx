"use client";

import { Check, Copy } from "lucide-react";
import type { ChatAgent } from "@/app/claude-code-terminal-ui/_components/session-chat";
import { CHECK_COMMAND, CHECK_ERROR, PROMPT, terminalReply, terminalText, type TerminalRow } from "./sample-reply";
import { useFlash } from "./use-flash";

const DIM = "text-[#999999]";
const BOLD = "font-semibold text-[#f2f2f2]";
const OK = "text-[#4eba65]";
const ROW_TONE: Record<TerminalRow["kind"], string> = {
  marker: "text-[#d4d4d4]",
  text: "text-[#d4d4d4]",
  code: "text-[#b1b9f9]",
  blank: "",
};
const CODEX_CODE = "text-[#56b6c2]";

const BAND: Record<ChatAgent, string> = { claude: "bg-[#373737]", codex: "bg-[#262626]" };
const PROMPT_MARK: Record<ChatAgent, string> = { claude: "❯", codex: "›" };

export type CopyHandler = (source: string, text: string, opts?: { selection?: boolean }) => void;

// The reply as a terminal shows it, rows and all. Its text is real: drag over
// it and copy, and the clipboard gets the same breaks a terminal would give.
export function TerminalCopyPane({ agent, onCopy }: { agent: ChatAgent; onCopy: CopyHandler }) {
  const [flashed, flash] = useFlash();
  const rows = terminalReply(agent);
  const codeTone = agent === "codex" ? CODEX_CODE : ROW_TONE.code;

  const copyAll = () => {
    onCopy("Copied from the terminal", terminalText(agent));
    flash("all");
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#161616]">
      <div
        role="region"
        aria-label="Terminal"
        className="min-h-0 flex-1 overflow-x-auto px-3 py-3 font-mono text-[10.5px] leading-[1.55] sm:px-3.5 sm:text-[12px]"
        onCopy={() => {
          const text = window.getSelection()?.toString();
          if (text) onCopy("Your selection in the terminal", text, { selection: true });
        }}
      >
        <div className={`-mx-3 px-3 py-0.5 whitespace-pre sm:-mx-3.5 sm:px-3.5 ${BAND[agent]}`}>
          <span className={DIM}>{PROMPT_MARK[agent]} </span>
          <span className="text-[#f2f2f2]">{PROMPT}</span>
        </div>
        <div className="mt-[1.55em] whitespace-pre">
          {agent === "claude" ? (
            <>
              <span className={OK}>⏺ </span>
              <span className={BOLD}>Bash</span>
              <span className="text-[#d4d4d4]">({CHECK_COMMAND})</span>
              {"\n"}
              <span className={DIM}>{"  ⎿  "}</span>
              <span className="text-[#e5534b]">{CHECK_ERROR}</span>
            </>
          ) : (
            <>
              <span className={OK}>• </span>
              <span className={BOLD}>Ran </span>
              <span className="text-[#d4d4d4]">{CHECK_COMMAND}</span>
              {"\n"}
              <span className={DIM}>{"  └ "}</span>
              <span className="text-[#e5534b]">{CHECK_ERROR}</span>
            </>
          )}
        </div>
        <pre className="mt-[1.55em] font-mono whitespace-pre">
          {rows.map((row, i) => (
            <span key={i} className={row.kind === "code" ? codeTone : ROW_TONE[row.kind]}>
              {row.kind === "marker" ? (
                <>
                  <span className={agent === "claude" ? "text-[#f2f2f2]" : DIM}>{row.text.slice(0, 1)}</span>
                  {row.text.slice(1)}
                </>
              ) : (
                row.text
              )}
              {i < rows.length - 1 && "\n"}
            </span>
          ))}
        </pre>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-[#2a2a2a] bg-[#1e1e1e] px-3.5 py-2.5 text-[12px] text-[#999999]">
        <span className="min-w-0 flex-1">A terminal has no Copy button: you drag over the reply and copy.</span>
        <button
          type="button"
          onClick={copyAll}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md bg-[#2c2c2c] px-3 font-medium text-[#e5e5e5] transition-colors hover:bg-[#363636] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50"
        >
          {flashed ? <Check className="h-3.5 w-3.5 text-[#86efac]" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
          {flashed ? "Copied" : "Select the reply and copy"}
        </button>
      </div>
    </div>
  );
}
