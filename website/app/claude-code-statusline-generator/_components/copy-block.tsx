"use client";

import { useRef, type ReactNode } from "react";
import { CircleCheck } from "lucide-react";
import { OutputCode } from "./output-code";
import { OutputCopyButton } from "./output-copy-button";
import type { CodeLang } from "./output-highlight";
import { COPY_FAILED_MESSAGE, selectText, useCopy } from "./output-use-copy";

export function CopyBlock({
  title,
  text,
  note,
  hint,
  lang = "plain",
  primary = false,
  copyLabel,
  onCopied,
}: {
  title: string;
  text: string;
  note: ReactNode;
  hint: string;
  lang?: CodeLang;
  primary?: boolean;
  copyLabel: string;
  onCopied?: () => void;
}) {
  const { state, copy } = useCopy();
  const codeRef = useRef<HTMLPreElement>(null);
  const onCopy = async () => {
    const ok = await copy(text);
    if (ok) onCopied?.();
    else selectText(codeRef.current);
  };

  const copied = state === "copied";

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.02]">
      <div className="flex items-center gap-3 border-b border-gray-100 bg-gray-50/80 py-1.5 pl-4 pr-1.5 dark:border-gray-800 dark:bg-white/[0.03]">
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-gray-600 dark:text-gray-300">
          {title}
        </span>
        <OutputCopyButton
          state={state}
          onClick={onCopy}
          label={copyLabel}
          variant={primary ? "primary" : "secondary"}
        />
      </div>
      <OutputCode ref={codeRef} text={text} lang={lang} height="short" label={title} />
      {state === "failed" && (
        <p className="border-t border-amber-200 bg-amber-50 px-4 py-2.5 text-xs leading-relaxed text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
          {COPY_FAILED_MESSAGE}
        </p>
      )}
      {state !== "failed" && (
        <div className="grid border-t border-gray-100 px-4 py-2.5 text-xs leading-relaxed dark:border-gray-800">
          <div
            className={`[grid-area:1/1] text-gray-500 transition-opacity duration-200 motion-reduce:transition-none dark:text-gray-400 ${copied ? "invisible opacity-0" : "opacity-100"}`}
          >
            {note}
          </div>
          <p
            aria-hidden
            className={`[grid-area:1/1] flex items-start gap-1.5 font-medium text-emerald-700 transition-opacity duration-200 motion-reduce:transition-none dark:text-emerald-300 ${copied ? "opacity-100" : "invisible opacity-0"}`}
          >
            <CircleCheck className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            {hint}
          </p>
        </div>
      )}
      <span role="status" className="sr-only">
        {copied ? `Copied. ${hint}` : state === "failed" ? COPY_FAILED_MESSAGE : ""}
      </span>
    </div>
  );
}
