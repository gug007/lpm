import { Terminal } from "lucide-react";
import type { InviteNames } from "./invite";

export function InviteCard({ tab, project, computer }: InviteNames) {
  const title = tab || project || "Terminal tab";
  const where = [tab && project, computer && `on ${computer}`].filter(Boolean).join(" ");
  return (
    <div className="mx-auto mt-7 flex w-fit max-w-full items-center gap-3.5 rounded-2xl border border-gray-200 bg-white p-3.5 pr-5 text-left sm:min-w-80 dark:border-gray-800 dark:bg-white/[0.02]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700 dark:bg-white/[0.06] dark:text-gray-300">
        <Terminal className="h-[18px] w-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        <span className="block text-[15px] font-semibold text-gray-900 dark:text-gray-100">
          {title}
        </span>
        {where && (
          <span className="mt-0.5 block text-[13px] text-gray-500 dark:text-gray-400">
            {where}
          </span>
        )}
      </span>
    </div>
  );
}
