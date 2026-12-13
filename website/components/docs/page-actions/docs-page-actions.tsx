"use client";

import { usePathname } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { markdownPathOf } from "@/lib/docs-pages";
import { useSplitMenu } from "@/lib/use-split-menu";
import { CopyPageButton } from "./copy-page-button";
import { OpenInMenu } from "./open-in-menu";

// Beside a docs page's title: its Markdown copied for an assistant, or the
// page handed to one.
export function DocsPageActions() {
  const markdownPath = markdownPathOf(usePathname());
  const { open, setOpen, menuId, rootRef, toggleRef, onBlur } = useSplitMenu();

  return (
    <div
      ref={rootRef}
      className="relative inline-flex shrink-0 self-start rounded-lg border border-gray-200 bg-white text-[13px] dark:border-gray-800 dark:bg-white/[0.03]"
      onBlur={onBlur}
    >
      <CopyPageButton markdownPath={markdownPath} />
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label="More ways to read this page"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-10 min-w-9 cursor-pointer items-center justify-center rounded-r-lg border-l border-gray-200 text-gray-500 transition-colors duration-200 hover:bg-gray-50 hover:text-gray-900 sm:min-h-9 dark:border-gray-800 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
      >
        <ChevronDown
          aria-hidden
          className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      <OpenInMenu
        id={menuId}
        open={open}
        markdownPath={markdownPath}
        onPick={() => setOpen(false)}
      />
    </div>
  );
}
