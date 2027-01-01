import { useEffect, useState } from "react";
import { fieldText, outsideText, readReset, type WindowKind } from "./pace-model";

const MESSAGE_DELAY_MS = 500;

export default function PaceResetField({
  id,
  kind,
  resetAt,
  typed,
  now,
  onReset,
  onRefused,
}: {
  id: string;
  kind: WindowKind;
  resetAt: number | null;
  typed: string | null;
  now: number | null;
  onReset: (resetAt: number) => void;
  onRefused: (typed: string) => void;
}) {
  const [refused, setRefused] = useState<string | null>(null);
  const message = typed && typed === refused ? outsideText(kind) : "";
  const messageId = `${id}-message`;

  useEffect(() => {
    if (!typed) return;
    const timer = setTimeout(() => setRefused(typed), MESSAGE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const read = (text: string) => {
    const next = readReset(kind, text, Date.now());
    if (next === null) onRefused(text);
    else onReset(next);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <label htmlFor={id} className="text-sm font-medium text-gray-900 dark:text-gray-100">
          Resets at
        </label>
        <input
          id={id}
          type={kind === "fiveHour" ? "time" : "datetime-local"}
          value={typed ?? (resetAt === null ? "" : fieldText(kind, resetAt))}
          min={kind === "weekly" && now !== null ? fieldText(kind, now) : undefined}
          aria-invalid={message ? true : undefined}
          aria-describedby={messageId}
          onChange={(e) => read(e.target.value)}
          className="min-h-11 rounded-xl border border-gray-300 bg-white px-3 text-base tabular-nums text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-900 aria-invalid:border-amber-600 sm:min-h-9 sm:text-sm dark:border-gray-700 dark:bg-white/[0.04] dark:text-gray-100 dark:focus-visible:ring-white dark:aria-invalid:border-amber-400"
        />
      </div>
      <p
        id={messageId}
        role="status"
        className="text-right text-[13px] leading-5 text-amber-800 dark:text-amber-200"
      >
        {message}
      </p>
    </div>
  );
}
