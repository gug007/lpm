import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

export function OutputDisclosure({
  id,
  label,
  lang,
  open,
  onToggle,
  className = "",
  children,
}: {
  id: string;
  label: string;
  lang: string;
  open: boolean;
  onToggle: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800 ${className}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center gap-2 px-3.5 text-left text-[13px] font-medium text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900 dark:text-gray-300 dark:hover:bg-white/[0.03] dark:hover:text-white dark:focus-visible:ring-white"
      >
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${open ? "" : "-rotate-90"}`}
          aria-hidden
        />
        {label}
        <span className="ml-auto font-mono text-xs font-normal text-gray-400 dark:text-gray-500">
          {lang}
        </span>
      </button>
      <div
        id={id}
        hidden={!open}
        className="border-t border-gray-200 bg-gray-50/60 dark:border-gray-800 dark:bg-black/20"
      >
        {open && children}
      </div>
    </div>
  );
}
