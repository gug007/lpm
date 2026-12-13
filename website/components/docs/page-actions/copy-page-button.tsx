"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleAlert, Copy, type LucideIcon } from "lucide-react";
import { trackDocsMarkdown } from "@/lib/analytics";

type Status = "idle" | "copied" | "failed";

const STATUS: Record<
  Status,
  { label: string; announcement: string; icon: LucideIcon; tone: string }
> = {
  idle: { label: "Copy page", announcement: "", icon: Copy, tone: "" },
  copied: {
    label: "Copied",
    announcement: "Page copied as Markdown",
    icon: Check,
    tone: "text-emerald-500",
  },
  failed: {
    label: "Copy failed",
    announcement: "Couldn't copy the page. Try View as Markdown instead.",
    icon: CircleAlert,
    tone: "text-rose-500",
  },
};

// Safari only lets a page write to the clipboard while the click is still
// being handled, so the write starts at once with the text still on its way.
async function writeClipboard(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      const blob = text.then((value) => new Blob([value], { type: "text/plain" }));
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
      return;
    } catch {}
  }
  await navigator.clipboard.writeText(await text);
}

export function CopyPageButton({ markdownPath }: { markdownPath: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const loaded = useRef<{ path: string; text: Promise<string> } | null>(null);

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  // Fetched as the pointer arrives, so the text is usually here by the click.
  const load = (): Promise<string> => {
    if (loaded.current?.path !== markdownPath) {
      const text = fetch(markdownPath).then((response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        return response.text();
      });
      text.catch(() => {
        if (loaded.current?.text === text) loaded.current = null;
      });
      loaded.current = { path: markdownPath, text };
    }
    return loaded.current.text;
  };
  const warmUp = () => void load().catch(() => {});

  const copy = async () => {
    try {
      await writeClipboard(load());
      setStatus("copied");
      trackDocsMarkdown("copy");
    } catch {
      setStatus("failed");
    }
  };

  const { label, announcement, icon: Icon, tone } = STATUS[status];

  return (
    <>
      <button
        type="button"
        onClick={copy}
        onPointerEnter={warmUp}
        onFocus={warmUp}
        className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-l-lg pl-3 pr-2.5 font-medium text-gray-600 transition-colors duration-200 hover:bg-gray-50 hover:text-gray-900 sm:min-h-9 dark:text-gray-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
      >
        <Icon aria-hidden className={`h-3.5 w-3.5 shrink-0 ${tone}`} />
        <span className="grid">
          <span aria-hidden className="invisible col-start-1 row-start-1">
            {STATUS.failed.label}
          </span>
          <span className="col-start-1 row-start-1 text-left">{label}</span>
        </span>
      </button>
      <span role="status" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
