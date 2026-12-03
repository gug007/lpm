import { useContext, useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { CodeRunContext, isShellLang, shellCommand } from "./codeRun";

interface CodeBlockActionsProps {
  code: string;
  lang: string;
}

const HEADER_BUTTON = "rounded px-1 text-[10px] hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)]";

// A code block's Copy, in its header or, for a block with no language and so no
// header, in its corner while it's pointed at or focused; and Run in terminal
// for a shell block where a project is at hand.
export function CodeBlockActions({ code, lang }: CodeBlockActionsProps) {
  const run = useContext(CodeRunContext);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = () => {
    void navigator.clipboard.writeText(code);
    setCopied(true);
  };

  if (!lang) {
    return (
      <button
        onClick={copy}
        title="Copy"
        aria-label={copied ? "Copied" : "Copy"}
        className={`absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg-primary)] ${
          copied
            ? "text-[var(--accent-green-text)] opacity-100"
            : "text-[var(--text-muted)] opacity-0 hover:text-[var(--text-primary)] focus-visible:opacity-100 group-hover:opacity-100"
        }`}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
    );
  }

  const command = run && isShellLang(lang) ? shellCommand(code) : "";
  return (
    <div className="flex items-center gap-1">
      {run && command && (
        <button
          onClick={() => run(command)}
          className={HEADER_BUTTON}
          title="Open a terminal with this typed at the prompt, for you to run"
        >
          run in terminal
        </button>
      )}
      <button
        onClick={copy}
        className={copied ? "rounded px-1 text-[10px] text-[var(--accent-green-text)]" : HEADER_BUTTON}
        title="Copy"
      >
        {copied ? "copied" : "copy"}
      </button>
    </div>
  );
}
