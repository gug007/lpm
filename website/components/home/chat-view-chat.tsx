import {
  BookmarkPlus,
  ChevronDown,
  Copy,
  Ellipsis,
  File,
  GitFork,
  History,
  Pencil,
  Reply,
  Terminal,
  Volume2,
  type LucideIcon,
} from "lucide-react";
import { ChatViewWindow } from "./chat-view-window";

const STEPS: { icon: LucideIcon; text: string; added?: number; removed?: number }[] = [
  { icon: Terminal, text: "Ran npm test · 1 failed" },
  { icon: File, text: "Read checkout.test.ts" },
  { icon: Pencil, text: "Edited checkout.test.ts", added: 6, removed: 2 },
  { icon: Terminal, text: "Ran npm test · 14 passed" },
];

const PROMPT_ACTIONS = [Copy, Pencil, History, GitFork, BookmarkPlus];
const REPLY_ACTIONS = [Copy, Volume2, Reply, Ellipsis];

const ACTION = "flex h-6 w-6 shrink-0 items-center justify-center";

export function ChatViewChat() {
  return (
    <ChatViewWindow
      view="chat"
      label="The same session as a chat: the prompt with Copy, Edit, Rewind, Fork and Save as skill under it, one line per step, and the reply with Copy, Read aloud, Reply and More under it"
    >
      <div className="flex min-h-0 flex-1 flex-col justify-end gap-2.5 overflow-hidden px-4 pb-2.5 pt-3.5">
        <div className="flex flex-col items-end gap-1 pl-[18%]">
          <p className="max-w-full rounded-[14px] bg-[#2e2e2e] px-3 py-[7px] text-[13.5px] leading-[1.45]">
            The checkout test fails about one run in five. Find out why
          </p>
          <div className="flex items-center gap-1.5 text-[11px] text-[#a0a0a0]">
            <span className="flex gap-0.5">
              {PROMPT_ACTIONS.map((Icon, i) => (
                <span key={i} className={ACTION}>
                  <Icon size={13} aria-hidden="true" />
                </span>
              ))}
            </span>
            10:41
          </div>
        </div>
        {STEPS.map(({ icon: Icon, text, added, removed }) => (
          <p key={text} className="flex items-center gap-2 text-[12.5px] leading-[1.4] text-[#a0a0a0]">
            <Icon size={13} aria-hidden="true" className="shrink-0" />
            <span>
              {text}
              {added !== undefined && (
                <>
                  {" "}
                  <span className="text-[#4ade80]">+{added}</span>{" "}
                  <span className="text-[#f87171]">−{removed}</span>
                </>
              )}
            </span>
          </p>
        ))}
        <p className="text-sm leading-relaxed">
          Two tests shared one cart, so whichever ran first left items behind.
          Each test now gets a fresh cart.
        </p>
        <div className="-mt-1 flex min-w-0 items-center gap-1.5 text-[#a0a0a0]">
          <span className="flex shrink-0 gap-0.5">
            {REPLY_ACTIONS.map((Icon, i) => (
              <span key={i} className={ACTION}>
                <Icon size={13} aria-hidden="true" />
              </span>
            ))}
          </span>
          <p className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11.5px]">
            <span className="flex shrink-0 items-center gap-1">
              1 file <span className="text-[#4ade80]">+6</span>
              <span className="text-[#f87171]">−2</span>
              <ChevronDown size={11} aria-hidden="true" />
            </span>
            <span aria-hidden="true" className="max-sm:hidden">·</span>
            <span className="min-w-0 shrink-[3] truncate max-sm:hidden">Opus 5.5</span>
            <span aria-hidden="true" className="max-sm:hidden">·</span>
            <span className="min-w-0 shrink truncate max-sm:hidden">High</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">10:42</span>
          </p>
        </div>
      </div>
      <div className="mx-3 mb-3 shrink-0 rounded-[10px] border border-[#333] bg-[#222] px-3 py-2 text-[13px] text-[#9a9a9a]">
        Reply to Claude…
      </div>
    </ChatViewWindow>
  );
}
