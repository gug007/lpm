import type { ReactNode } from "react";
import { MessageSquare, SquareTerminal } from "lucide-react";

type Props = {
  view: "terminal" | "chat";
  children: ReactNode;
};

const cell = (on: boolean) =>
  `flex h-5 w-6 items-center justify-center rounded-[5px] ${on ? "bg-[#404040] text-white" : ""}`;

// The pointer aims at the switch by its distance from the window's top right
// corner, so the header's height and right padding are part of that aim.
export function ChatViewWindow({ view, children }: Props) {
  const terminal = view === "terminal";
  return (
    <div
      className={`flex h-full flex-col overflow-hidden rounded-[14px] shadow-[0_24px_48px_-28px_rgba(17,24,39,0.55)] ring-1 ring-gray-900/10 dark:ring-white/10 ${
        terminal ? "bg-[#121212] text-[#d4d4d4]" : "bg-[#1a1a1a] text-[#ececec]"
      }`}
    >
      <div
        className={`flex h-[34px] shrink-0 items-center justify-between gap-2 border-b pl-3.5 pr-2 text-xs font-medium text-[#a3a3a3] ${
          terminal ? "border-[#262626] bg-[#1c1c1c]" : "border-[#2a2a2a] bg-[#1f1f1f]"
        }`}
      >
        <span className="truncate">storefront · Claude Code</span>
        <span className="flex gap-0.5 rounded-[7px] bg-[#262626] p-0.5">
          <span className={cell(terminal)}>
            <SquareTerminal size={12} aria-hidden="true" />
          </span>
          <span className={cell(!terminal)}>
            <MessageSquare size={12} aria-hidden="true" />
          </span>
        </span>
      </div>
      {children}
    </div>
  );
}
