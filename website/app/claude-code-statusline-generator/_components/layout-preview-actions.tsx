"use client";

import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Check, Link2, RotateCcw, Undo2 } from "lucide-react";
import { isDefaultHash } from "./layout-share-hash";
import { useReset } from "./layout-use-reset";
import { shareUrl } from "./layout-use-share-hash";
import { useCopy, type CopyState } from "./output-use-copy";

const BUTTON =
  "inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium text-gray-700 transition-colors hover:border-gray-300 hover:text-gray-900 aria-disabled:cursor-default aria-disabled:opacity-45 aria-disabled:hover:border-gray-200 aria-disabled:hover:text-gray-700 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-300 dark:hover:border-gray-700 dark:hover:text-white dark:aria-disabled:hover:border-gray-800 dark:aria-disabled:hover:text-gray-300";

type Status = "idle" | "reset" | "restored";

const MESSAGES: Record<Status, string> = {
  idle: "",
  reset: "Back to the default line. Press Undo to bring yours back.",
  restored: "Your line is back.",
};

const COPY_MESSAGES: Record<CopyState, string> = {
  idle: "",
  copied: "Share link copied.",
  failed: "Couldn't copy. The link is in the address bar.",
};

export function LayoutPreviewActions<T>({
  value,
  setValue,
  defaults,
  shareHash,
}: {
  value: T;
  setValue: Dispatch<SetStateAction<T>>;
  defaults: T;
  shareHash: string;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const { state: copyState, copy } = useCopy(2000);
  const { canUndo, reset, undo } = useReset(value, setValue, defaults);

  useEffect(() => {
    if (status === "idle") return;
    const timer = window.setTimeout(() => setStatus("idle"), status === "reset" ? 8000 : 2000);
    return () => window.clearTimeout(timer);
  }, [status]);

  const resetDisabled = isDefaultHash(shareHash) && !canUndo;
  const onResetClick = () => {
    if (canUndo) {
      undo();
      setStatus("restored");
    } else if (!resetDisabled) {
      reset();
      setStatus("reset");
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={onResetClick}
        aria-disabled={resetDisabled || undefined}
        title={resetDisabled ? "Already the default line" : undefined}
        className={BUTTON}
      >
        {canUndo ? (
          <Undo2 className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        )}
        {canUndo ? "Undo" : "Reset"}
      </button>
      <button type="button" onClick={() => copy(shareUrl(shareHash))} className={BUTTON}>
        {copyState === "copied" ? (
          <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
        ) : (
          <Link2 className="h-3.5 w-3.5" aria-hidden />
        )}
        {copyState === "copied" ? "Copied" : "Copy share link"}
      </button>
      <p aria-live="polite" className="sr-only">
        {COPY_MESSAGES[copyState] || MESSAGES[status]}
      </p>
    </div>
  );
}
