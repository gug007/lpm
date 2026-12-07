import { useContext, useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ensureLang, tokenizeLines, tokenStyle, type Token } from "../highlight";
import { CodeBlockHeader } from "./CodeBlockHeader";
import type { CodeFile } from "./codeBlockInfo";
import { CodeRevealContext } from "./codeRun";
import { renderWithLinks } from "./messageLinks";

// A fence with no language, or a prose one, holds words (an agent's draft of a
// reply, a quoted message), which wrap; code keeps its lines and scrolls.
const PROSE_LANGS = new Set(["", "text", "txt", "plain", "plaintext", "markdown", "md"]);
// Past this many lines a block folds to its first fifteen or so.
const FOLD_LINES = 25;

// A code block under its header, coloured once its language loads. A long one
// folds behind a fade that says how many lines it has, and shows them all while
// Find looks through the words.
export function MessageCodeBlock({ code, lang, file }: { code: string; lang: string; file?: CodeFile }) {
  const [lines, setLines] = useState<Token[][] | null>(null);
  const revealed = useContext(CodeRevealContext);
  const [whole, setWhole] = useState(false);

  useEffect(() => {
    if (!lang) {
      setLines(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const ok = await ensureLang(lang);
      if (!ok) return;
      try {
        const result = await tokenizeLines(code, lang);
        if (!cancelled) setLines(result);
      } catch {
        /* fall through to plain rendering */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, lang]);

  const count = useMemo(() => {
    let n = 1;
    for (let i = code.indexOf("\n"); i !== -1; i = code.indexOf("\n", i + 1)) n++;
    return n;
  }, [code]);
  const folds = count > FOLD_LINES && !revealed;
  const folded = folds && !whole;
  const wrap = PROSE_LANGS.has(lang.toLowerCase()) ? "whitespace-pre-wrap break-words" : "overflow-x-auto";
  return (
    <div
      data-speech-skip
      className="my-2 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-code,var(--bg-hover))]"
    >
      <CodeBlockHeader code={code} lang={lang} file={file} />
      <div className="relative">
        <pre
          className={`select-text px-3 py-2 text-[12.5px] leading-5 ${wrap} ${folded ? "max-h-[19rem] overflow-y-hidden" : ""}`}
        >
          <code className="font-mono">
            {lines
              ? lines.map((tokens, i) => (
                  <div key={i}>
                    {tokens.length === 0 ? (
                      <span>&nbsp;</span>
                    ) : (
                      tokens.map((t, j) => (
                        <span key={j} className="code-token" style={tokenStyle(t)}>
                          {renderWithLinks(t.content)}
                        </span>
                      ))
                    )}
                  </div>
                ))
              : renderWithLinks(code)}
          </code>
        </pre>
        {folded && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[var(--bg-code,var(--bg-hover))] to-transparent"
          />
        )}
      </div>
      {folds && (
        <button
          type="button"
          data-find-skip
          aria-expanded={whole}
          onClick={() => setWhole(!whole)}
          className="flex h-7 w-full items-center gap-1.5 border-t border-[var(--border)] px-3 text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)]"
        >
          <ChevronDown size={12} aria-hidden="true" className={whole ? "rotate-180" : ""} />
          {whole ? "Show less" : `Show all ${count} lines`}
        </button>
      )}
    </div>
  );
}
