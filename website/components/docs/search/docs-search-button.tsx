"use client";

import { Search } from "lucide-react";
import { detectedOs, usePlatform } from "@/lib/use-platform";
import { openDocsSearch } from "./open-docs-search";
import { loadDocsIndex } from "./use-docs-index";

// The index starts loading as the pointer arrives, so results are there by
// the time the first letters are.
const warmUp = () => void loadDocsIndex().catch(() => {});

export function DocsSearchButton({
  label = "Search",
  className = "",
  onClick = openDocsSearch,
}: {
  label?: string;
  className?: string;
  onClick?: () => void;
}) {
  const os = detectedOs(usePlatform());
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={warmUp}
      onFocus={warmUp}
      aria-haspopup="dialog"
      aria-label={label === "Search" ? "Search the docs" : label}
      className={`flex w-full items-center gap-2 border border-gray-200 bg-white text-left text-gray-500 transition-colors duration-200 hover:border-gray-300 hover:text-gray-900 dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-400 dark:hover:border-gray-700 dark:hover:text-white ${className}`}
    >
      <Search className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <kbd className="hidden shrink-0 rounded border border-gray-200 px-1.5 font-sans text-[11px] leading-[18px] lg:inline dark:border-gray-700">
        {os === "windows" || os === "linux" ? "Ctrl K" : "⌘K"}
      </kbd>
    </button>
  );
}
