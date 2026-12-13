"use client";

import { useRef } from "react";
import { Check, Copy, TextSelect } from "lucide-react";
import { COPY_FAILED_MESSAGE, selectText, useCopy } from "./output-use-copy";

export function OutputInlineCommand({
  command,
  label,
  hint,
}: {
  command: string;
  label: string;
  hint: string;
}) {
  const { state, copy } = useCopy();
  const codeRef = useRef<HTMLElement>(null);
  const Icon = state === "copied" ? Check : state === "failed" ? TextSelect : Copy;

  const onCopy = async () => {
    if (!(await copy(command))) selectText(codeRef.current);
  };

  return (
    <div className="min-w-0">
      <div className="flex min-w-0 items-stretch overflow-hidden rounded-xl border border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-black/30">
        <span aria-hidden className="select-none py-2.5 pl-3 font-mono text-[12.5px] text-gray-400 dark:text-gray-500">
          $
        </span>
        <code
          ref={codeRef}
          tabIndex={0}
          className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap px-2 py-2.5 font-mono text-[12.5px] text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-400 dark:text-gray-200"
        >
          {command}
        </code>
        <button
          type="button"
          onClick={onCopy}
          aria-label={label}
          title={label}
          className={`flex w-11 shrink-0 items-center justify-center border-l border-gray-200 transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900 dark:border-gray-800 dark:focus-visible:ring-white ${
            state === "copied"
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
              : "text-gray-500 hover:bg-white hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden />
        </button>
      </div>
      {state === "failed" && (
        <p className="mt-1.5 text-xs text-amber-800 dark:text-amber-200">{COPY_FAILED_MESSAGE}</p>
      )}
      <span role="status" className="sr-only">
        {state === "copied" ? `Copied. ${hint}` : ""}
      </span>
    </div>
  );
}
