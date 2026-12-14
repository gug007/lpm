import { Fragment, useContext, useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { ensureLang, tokenizeLines, type Token } from "../highlight";
import { isPlainTextLang, isProseLang } from "./codeBlockInfo";
import { CodePathsContext, CodeRevealContext } from "./codeRun";
import { useCodeWrap } from "./codeWrap";
import { MessageCodeLine } from "./MessageCodeLine";
import { blankLinks, renderWithLinks } from "./messageLinks";

// Past this many lines a block folds to its first fifteen or so.
const FOLD_LINES = 25;

// A code block's lines, coloured once their language loads, with the files they
// name opening where the view offers that. A long one folds behind a fade that
// says how many lines it has, and shows them all while Find looks through the
// words. Long lines scroll sideways unless the reader picked Wrap.
export function MessageCodeLines({ code, lang }: { code: string; lang: string }) {
  const [lines, setLines] = useState<Token[][] | null>(null);
  const revealed = useContext(CodeRevealContext);
  const wrapped = useCodeWrap();
  const findPaths = useContext(CodePathsContext);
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

  const found = useMemo(() => {
    if (!findPaths) return null;
    const texts = lines ? lines.map((tokens) => tokens.map((t) => t.content).join("")) : code.split("\n");
    return texts.map((text) => ({ text, paths: findPaths(blankLinks(text), lang) }));
  }, [findPaths, lines, code, lang]);

  const count = useMemo(() => {
    let n = 1;
    for (let i = code.indexOf("\n"); i !== -1; i = code.indexOf("\n", i + 1)) n++;
    return n;
  }, [code]);
  const folds = count > FOLD_LINES && !revealed;
  const folded = folds && !whole;
  const wrap = isProseLang(lang) || wrapped ? "whitespace-pre-wrap break-words" : "overflow-x-auto";
  return (
    <>
      <div className="relative">
        <pre
          data-speech={isPlainTextLang(lang) || undefined}
          className={`select-text px-3 py-2 text-[12.5px] leading-5 ${wrap} ${folded ? "max-h-[19rem] overflow-y-hidden" : ""}`}
        >
          <code className="font-mono">
            {lines
              ? lines.map((tokens, i) => (
                  <div key={i}>
                    {tokens.length === 0 ? (
                      <span>&nbsp;</span>
                    ) : (
                      <MessageCodeLine tokens={tokens} paths={found?.[i]?.paths} />
                    )}
                  </div>
                ))
              : found
                ? found.map(({ text, paths }, i) => (
                    <Fragment key={i}>
                      {i > 0 && "\n"}
                      <MessageCodeLine tokens={text} paths={paths} />
                    </Fragment>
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
    </>
  );
}
