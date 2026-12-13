"use client";

import { useId, type ReactNode } from "react";

export function LayoutToggle({
  label,
  description,
  checked,
  onChange,
  aside,
}: {
  label: string;
  description: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  aside?: ReactNode;
}) {
  const id = useId();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={`${id}-label`}
      aria-describedby={`${id}-description`}
      onClick={() => onChange(!checked)}
      className="flex min-h-14 w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-gray-50 focus-visible:outline-offset-[-2px] dark:hover:bg-white/[0.03]"
    >
      <span className="min-w-0 flex-1">
        <span
          id={`${id}-label`}
          className="block text-sm font-medium text-gray-900 dark:text-gray-100"
        >
          {label}
        </span>
        <span
          id={`${id}-description`}
          className="mt-0.5 block text-pretty text-xs leading-relaxed text-gray-500 dark:text-gray-400"
        >
          {description}
        </span>
      </span>
      {aside}
      <span className="flex shrink-0 items-center gap-2">
        <span
          aria-hidden
          className={`w-6 text-right text-xs font-medium ${
            checked ? "text-gray-900 dark:text-gray-100" : "text-gray-400 dark:text-gray-500"
          }`}
        >
          {checked ? "On" : "Off"}
        </span>
        <span
          aria-hidden
          className={`relative inline-flex h-6 w-10 items-center rounded-full motion-safe:transition-colors motion-safe:duration-200 ${
            checked ? "bg-gray-900 dark:bg-white" : "bg-gray-200 dark:bg-gray-700"
          }`}
        >
          <span
            className={`h-5 w-5 rounded-full shadow-sm motion-safe:transition-transform motion-safe:duration-200 ${
              checked
                ? "translate-x-[18px] bg-white dark:bg-gray-900"
                : "translate-x-0.5 bg-white dark:bg-gray-300"
            }`}
          />
        </span>
      </span>
    </button>
  );
}
