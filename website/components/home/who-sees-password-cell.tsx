import { Eye, EyeOff, Lock, Minus } from "lucide-react";
import { holds, type Mode, type Status } from "./who-sees-password-data";

const ICONS = { sees: Eye, locked: Lock, never: EyeOff, unused: Minus } as const;

const HELD: Record<Mode, { text: string; dot: string }> = {
  lpm: {
    text: "font-semibold text-green-700 dark:text-green-400",
    dot: "bg-green-100 dark:bg-green-400/15",
  },
  paste: {
    text: "font-semibold text-orange-700 dark:text-orange-400",
    dot: "bg-orange-100 dark:bg-orange-400/15",
  },
};

const CLEAR = {
  text: "text-gray-600 dark:text-gray-400",
  dot: "bg-gray-100 dark:bg-white/[0.07]",
};

export function WhoSeesPasswordCell({ mode, status }: { mode: Mode; status: Status }) {
  const Icon = ICONS[status.tone];
  const tone = holds(status.tone) ? HELD[mode] : CLEAR;
  return (
    <td className="px-1.5 py-3 align-middle sm:px-4 sm:py-3.5">
      <span
        className={`flex flex-col items-center gap-1.5 text-center text-[13px] leading-snug sm:flex-row sm:gap-2.5 sm:text-left sm:text-[15px] ${tone.text}`}
      >
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${tone.dot}`}>
          <Icon className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
        </span>
        {status.label}
      </span>
    </td>
  );
}
