import { useContext, useMemo, type ReactNode } from "react";
import { Check, Copy, FileText, Play } from "lucide-react";
import { copyToClipboard } from "../copyToClipboard";
import { useConfirmFlash } from "../hooks/useConfirmFlash";
import { isPlainTextLang, type CodeFile } from "./codeBlockInfo";
import { CodeOpenContext, CodeRunContext, blockCommand } from "./codeRun";
import { PageReaderContext } from "./pageReader";

const BUTTON =
  "flex h-6 items-center gap-1 rounded px-1.5 text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)]";

// Over every code block, always in sight: what it's written in and the file it
// shows, whether the reading aloud of its page passes over it, then Run in
// terminal for a block of commands where a project is at hand, Open for a file
// the block names where it can open, and Copy. `children` go ahead of them all.
export function CodeBlockHeader({
  code,
  lang,
  file,
  children,
}: {
  code: string;
  lang: string;
  file?: CodeFile;
  children?: ReactNode;
}) {
  const run = useContext(CodeRunContext);
  const open = useContext(CodeOpenContext);
  const passedOver = useContext(PageReaderContext)?.reading && !isPlainTextLang(lang);
  const [copied, flashCopied] = useConfirmFlash();

  const copy = () => void copyToClipboard(code).then((ok) => ok && flashCopied());

  const command = useMemo(() => (run ? blockCommand(code, lang, file) : ""), [run, code, lang, file]);
  const where = file && (file.line ? `${file.raw}:${file.line}` : file.raw);
  return (
    <div
      data-find-skip
      className="flex h-8 min-w-0 items-center gap-2 border-b border-[var(--border)] pl-3 pr-1 font-mono text-[11.5px] text-[var(--text-muted)]"
    >
      <span className="shrink-0">{lang || "text"}</span>
      {where && (
        <span dir="rtl" title={where} className="min-w-0 truncate text-[var(--text-secondary)]">
          <bdi>{where}</bdi>
        </span>
      )}
      <span className="ml-auto flex shrink-0 items-center gap-0.5 font-sans">
        {passedOver && <span className="px-1.5">Not read aloud</span>}
        {children}
        {run && command && (
          <button
            type="button"
            onClick={() => run(command)}
            className={BUTTON}
            title="Open a terminal with this typed at the prompt, for you to run"
          >
            <Play size={11} aria-hidden="true" />
            Run in terminal
          </button>
        )}
        {open && file && (
          <button type="button" onClick={() => open(file)} className={BUTTON} title={`Open ${where}`}>
            <FileText size={12} aria-hidden="true" />
            Open
          </button>
        )}
        <button
          type="button"
          onClick={copy}
          title="Copy"
          aria-label={copied ? "Copied" : "Copy"}
          className={`${BUTTON} w-6 justify-center px-0 ${copied ? "text-[var(--accent-green-text)]" : ""}`}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </button>
      </span>
    </div>
  );
}
