"use client";

import { useRef } from "react";
import { Check, Copy, TextSelect } from "lucide-react";
import { selectText, useCopy } from "@/lib/use-copy";

const TEXT = "code, [data-copy-text]";

// The small Copy button beside a command or a value. When the browser blocks the
// clipboard it selects the text instead: the closest code, or element marked
// data-copy-text. `className` places it.
export function CopyButton({
  text,
  label,
  idleText = "Copy",
  className = "",
}: {
  text: string;
  label: string;
  idleText?: string;
  className?: string;
}) {
  const { state, copy } = useCopy(1500);
  const copied = state === "copied";
  const blocked = state === "failed";
  const buttonRef = useRef<HTMLButtonElement>(null);

  const onCopy = async () => {
    if (await copy(text)) return;
    selectText(
      buttonRef.current
        ?.closest(`:has(${TEXT})`)
        ?.querySelector<HTMLElement>(TEXT) ?? null,
    );
  };

  return (
    <span className={`inline-flex shrink-0 font-sans ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={onCopy}
        aria-label={label}
        className="inline-flex min-h-7 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-gray-200 bg-white px-2.5 text-[11px] font-medium text-gray-600 transition-colors hover:border-gray-300 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:border-gray-600 dark:hover:text-white dark:focus-visible:ring-white pointer-coarse:min-h-9"
      >
        {copied ? (
          <Check
            className="h-3 w-3 text-emerald-600 dark:text-emerald-400"
            aria-hidden
          />
        ) : blocked ? (
          <TextSelect className="h-3 w-3" aria-hidden />
        ) : (
          <Copy className="h-3 w-3" aria-hidden />
        )}
        {copied ? "Copied" : blocked ? "Text selected" : idleText}
      </button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : blocked ? "The text is selected" : ""}
      </span>
    </span>
  );
}
