"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import {
  SEGMENTED,
  SEGMENT_OFF,
  SEGMENT_ON,
} from "@/app/claude-code-codex-token-usage/_components/page-styles";

const KEY_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

const BOX =
  "gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1 dark:border-gray-800 dark:bg-white/[0.03]";
const BOX_ITEM =
  "inline-flex min-h-10 items-center justify-center rounded-lg px-2 text-sm sm:min-w-12 sm:px-3 font-medium motion-safe:transition-colors motion-safe:duration-150";
const BOX_ON =
  "bg-white text-gray-900 shadow-sm ring-1 ring-gray-900/10 dark:bg-gray-700 dark:text-white dark:ring-white/10";
const BOX_OFF =
  "text-gray-500 hover:bg-white/70 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white/[0.06] dark:hover:text-white";
const SEGMENT_ITEM =
  "px-3! transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 dark:focus-visible:ring-white";

export function OptionSwitch<T extends string>({
  label,
  value,
  options,
  onChange,
  segmented = false,
  className,
  itemClassName = "",
}: {
  label: string;
  value: T;
  options: { id: T; label: ReactNode; name?: string }[];
  onChange: (id: T) => void;
  segmented?: boolean;
  className?: string;
  itemClassName?: string;
}) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEP[event.key];
    if (!step) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.id === value);
    const next = (index + step + options.length) % options.length;
    onChange(options[next].id);
    buttons.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={
        segmented ? `${SEGMENTED} ${className ?? ""}` : `${className ?? "inline-flex flex-wrap"} ${BOX}`
      }
    >
      {options.map((option, index) => {
        const selected = option.id === value;
        const look = segmented
          ? `${selected ? SEGMENT_ON : SEGMENT_OFF} ${SEGMENT_ITEM}`
          : `${BOX_ITEM} ${selected ? BOX_ON : BOX_OFF}`;
        return (
          <button
            key={option.id}
            ref={(node) => {
              buttons.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.name}
            title={option.name}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.id)}
            className={`${look} ${itemClassName}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
