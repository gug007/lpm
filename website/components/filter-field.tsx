"use client";

import { useId } from "react";
import { Search, X } from "lucide-react";

type Props = {
  label: string;
  placeholder: string;
  value: string;
  onValue: (value: string) => void;
  className?: string;
};

// The text stays at 16px on phones, where iOS zooms the page into a smaller one.
export function FilterField({
  label,
  placeholder,
  value,
  onValue,
  className = "",
}: Props) {
  const id = useId();
  return (
    <div className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
      />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onValue(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        className="h-11 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-11 text-base text-gray-900 text-ellipsis placeholder:text-gray-500 focus:border-gray-400 focus:outline-none sm:text-sm dark:border-gray-800 dark:bg-white/[0.03] dark:text-gray-100 dark:placeholder:text-gray-400 dark:focus:border-gray-600 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onValue("")}
          aria-label="Clear"
          className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-white/[0.06] dark:hover:text-white"
        >
          <X aria-hidden className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
