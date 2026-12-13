"use client";

import { Check, Copy, TextSelect } from "lucide-react";
import type { CopyState } from "./output-use-copy";

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-xl font-medium transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-gray-900 dark:focus-visible:ring-white dark:focus-visible:ring-offset-[#111]";

const VARIANT = {
  primary: {
    idle: "bg-gray-900 text-white hover:bg-gray-700 dark:bg-white dark:text-gray-900 dark:hover:bg-gray-200",
    copied: "bg-emerald-700 text-white dark:bg-emerald-400 dark:text-gray-950",
  },
  secondary: {
    idle: "border border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:text-gray-900 dark:border-gray-700 dark:bg-white/[0.04] dark:text-gray-200 dark:hover:border-gray-500 dark:hover:text-white",
    copied:
      "border border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-300",
  },
} as const;

const SIZE = {
  lg: "min-h-11 px-5 text-sm",
  md: "min-h-10 px-3.5 text-[13px]",
} as const;

export function OutputCopyButton({
  state,
  onClick,
  label,
  idleText = "Copy",
  variant = "secondary",
  size = "md",
}: {
  state: CopyState;
  onClick: () => void;
  label: string;
  idleText?: string;
  variant?: keyof typeof VARIANT;
  size?: keyof typeof SIZE;
}) {
  const done = state === "copied";
  const text = done ? "Copied" : state === "failed" ? "Text selected" : idleText;
  const Icon = done ? Check : state === "failed" ? TextSelect : Copy;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`${BASE} ${SIZE[size]} ${done ? VARIANT[variant].copied : VARIANT[variant].idle}`}
    >
      <Icon className="h-4 w-4" aria-hidden />
      {text}
    </button>
  );
}
