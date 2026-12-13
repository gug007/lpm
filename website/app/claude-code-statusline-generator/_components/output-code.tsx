"use client";

import { useMemo, type Ref } from "react";
import { TONE_CLASS, tokenize, type CodeLang } from "./output-highlight";

const HEIGHTS = {
  short: "max-h-60",
  tall: "max-h-[28rem]",
} as const;

export function OutputCode({
  text,
  lang,
  height,
  label,
  ref,
}: {
  text: string;
  lang: CodeLang;
  height: keyof typeof HEIGHTS;
  label: string;
  ref?: Ref<HTMLPreElement>;
}) {
  const tokens = useMemo(() => tokenize(text, lang), [text, lang]);
  return (
    <pre
      ref={ref}
      tabIndex={0}
      aria-label={label}
      className={`overflow-auto overscroll-x-contain px-4 py-3 font-mono text-[12.5px] leading-relaxed text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-400 dark:text-gray-200 dark:focus-visible:ring-gray-500 ${HEIGHTS[height]}`}
    >
      <code>
        {tokens.map((token, index) =>
          token.tone ? (
            <span key={index} className={TONE_CLASS[token.tone]}>
              {token.text}
            </span>
          ) : (
            token.text
          ),
        )}
      </code>
    </pre>
  );
}
