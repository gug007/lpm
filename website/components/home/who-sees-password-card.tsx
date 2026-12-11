import { WhoSeesPasswordBadge } from "./who-sees-password-badge";
import { holds, type Holder, type Mode } from "./who-sees-password-data";

export function WhoSeesPasswordCard({ holder, mode }: { holder: Holder; mode: Mode }) {
  const { tone, label } = holder.status[mode];
  const frame = holds(tone)
    ? "border-violet-300 bg-violet-50/70 dark:border-violet-400/40 dark:bg-violet-400/[0.07]"
    : "border-gray-200 bg-white dark:border-gray-800 dark:bg-white/[0.02]";
  return (
    <li
      className={`flex items-center gap-3.5 rounded-2xl border p-3.5 transition-[background-color,border-color,opacity] duration-200 motion-reduce:transition-none lg:flex-col lg:gap-2.5 lg:p-5 lg:text-center ${frame} ${tone === "unused" ? "opacity-55" : ""}`}
    >
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl lg:h-14 lg:w-14 lg:rounded-2xl ${holder.tile}`}
      >
        {holder.art}
      </span>
      <span className="min-w-0 flex-1 lg:flex-none">
        <span className="block text-[15px] font-semibold text-gray-950 dark:text-white">{holder.name}</span>
        <span className="mt-0.5 block text-[13px] leading-snug text-gray-600 dark:text-gray-400">{holder.note}</span>
      </span>
      <span className="lg:mt-auto lg:pt-1">
        <WhoSeesPasswordBadge tone={tone} label={label} />
      </span>
    </li>
  );
}
