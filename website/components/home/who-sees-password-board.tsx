"use client";

import { useState } from "react";
import { WhoSeesPasswordCard } from "./who-sees-password-card";
import { FOOTNOTES, HOLDERS, MODES, holds, type Mode } from "./who-sees-password-data";

export function WhoSeesPasswordBoard() {
  const [mode, setMode] = useState<Mode>("lpm");
  const count = HOLDERS.filter((h) => holds(h.status[mode].tone)).length;
  return (
    <div className="flex flex-col items-center gap-7">
      <div
        role="group"
        aria-label="Where the password comes from"
        className="grid grid-cols-2 gap-0.5 rounded-full bg-gray-100 p-[3px] ring-1 ring-inset ring-gray-200 dark:bg-gray-800/60 dark:ring-white/10"
      >
        {MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            aria-pressed={mode === m.mode}
            onClick={() => setMode(m.mode)}
            className="min-h-11 cursor-pointer rounded-full px-4 text-[14px] font-semibold text-gray-600 transition-colors aria-pressed:bg-white aria-pressed:text-gray-900 aria-pressed:shadow-[0_0_0_1px_rgba(229,231,235,1),0_1px_3px_rgba(0,0,0,0.12)] motion-reduce:transition-none sm:px-6 dark:text-gray-300 dark:aria-pressed:bg-[#2e2e2e] dark:aria-pressed:text-white dark:aria-pressed:shadow-[0_0_0_1px_rgba(255,255,255,0.1)]"
          >
            {m.label}
          </button>
        ))}
      </div>

      <p aria-live="polite" className="flex items-baseline gap-3">
        <span
          className={`text-6xl font-extrabold leading-none tracking-tight tabular-nums ${mode === "lpm" ? "text-green-700 dark:text-green-400" : "text-orange-700 dark:text-orange-400"}`}
        >
          {count}
        </span>
        <span className="text-base text-gray-700 sm:text-[17px] dark:text-gray-300">
          places your password ends up
        </span>
      </p>

      <ul className="grid w-full gap-2.5 lg:grid-cols-5 lg:gap-3.5">
        {HOLDERS.map((holder) => (
          <WhoSeesPasswordCard key={holder.name} holder={holder} mode={mode} />
        ))}
      </ul>

      <p className="max-w-2xl text-pretty text-center text-[15px] leading-relaxed text-gray-600 dark:text-gray-400">
        {FOOTNOTES[mode]}
      </p>
    </div>
  );
}
