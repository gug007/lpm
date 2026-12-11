import { Eye, EyeOff, Lock } from "lucide-react";
import { holds, type Tone } from "./who-sees-password-data";

const ICONS = { sees: Eye, locked: Lock, never: EyeOff, unused: null } as const;

export function WhoSeesPasswordBadge({ tone, label }: { tone: Tone; label: string }) {
  const Icon = ICONS[tone];
  const color = holds(tone)
    ? "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200"
    : "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300";
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors duration-200 motion-reduce:transition-none ${color}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
      {label}
    </span>
  );
}
