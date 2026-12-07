"use client";

import { useCallback, useState, type MouseEvent } from "react";
import { Check, Copy, Ellipsis, Play } from "lucide-react";
import { CHAT_SESSIONS, type ChatAgent } from "@/app/claude-code-terminal-ui/_components/session-chat";
import { ChatMenu, type MenuItem, type MenuPlace } from "./chat-menu";
import { CHECK_COMMAND, CHECK_ERROR, COMMAND, LINK, MARKDOWN, PLAIN_TEXT, PROMPT } from "./sample-reply";
import type { CopyHandler } from "./terminal-copy-pane";
import { useFlash } from "./use-flash";

const ICON_BUTTON =
  "flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50";
const CODE_BUTTON =
  "flex h-6 items-center gap-1 rounded px-1.5 text-[11.5px] text-[#919191] hover:bg-[#1a1a1a] hover:text-[#e5e5e5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50";

type Menu = { items: MenuItem[]; at: MenuPlace; more?: boolean };

// The same reply in lpm's chat view, with each of the copies the app offers
// on it: Copy and ⋯ under the reply, Copy on the code block, and right-click
// on the reply or on the step above it.
export function ChatCopyPane({ agent, onCopy }: { agent: ChatAgent; onCopy: CopyHandler }) {
  const [flashed, flash] = useFlash();
  const [menu, setMenu] = useState<Menu | null>(null);
  const [ranNote, setRanNote] = useState(false);
  const session = CHAT_SESSIONS[agent];
  const closeMenu = useCallback(() => setMenu(null), []);

  const take = (id: string, source: string, text: string) => {
    onCopy(source, text);
    flash(id);
  };
  const replyItems: MenuItem[] = [
    { label: "Copy", onSelect: () => take("reply", "Copy under the reply in lpm", PLAIN_TEXT) },
    { label: "Copy as Markdown", onSelect: () => take("reply", "Copy as Markdown in lpm", MARKDOWN) },
  ];
  const stepItems: MenuItem[] = [
    { label: "Copy", onSelect: () => take("step", "Copy on a step in lpm", `Ran ${CHECK_COMMAND}\n${CHECK_ERROR}`) },
    { label: "Copy command", onSelect: () => take("step", "Copy command in lpm", CHECK_COMMAND) },
  ];
  const openAt = (items: MenuItem[]) => (e: MouseEvent) => {
    if (window.getSelection()?.toString()) return;
    e.preventDefault();
    setMenu({ items, at: { x: e.clientX, y: e.clientY } });
  };
  const openBelow = (e: MouseEvent<HTMLButtonElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setMenu({ items: replyItems, at: { x: box.left, y: box.bottom + 4 }, more: true });
  };

  return (
    <div
      role="region"
      aria-label={`${session.name} chat`}
      className="flex min-h-0 flex-1 flex-col"
      onCopy={() => {
        const text = window.getSelection()?.toString();
        if (text) onCopy("Your selection in lpm", text, { selection: true });
      }}
    >
      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-3 px-4 py-4 sm:px-5">
        <div className="flex justify-end">
          <p className="max-w-[82%] rounded-[18px] bg-[#2f2f2f] px-3.5 py-2 text-[14px] leading-[1.45]">{PROMPT}</p>
        </div>
        <p
          onContextMenu={openAt(stepItems)}
          title="Right-click for Copy command"
          className="flex min-w-0 items-center gap-1.5 text-[13px] text-[#b3b3b3]"
        >
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#f87171]" />
          <span>Ran</span>
          <code className="min-w-0 truncate font-mono text-[12.5px] text-[#e5e5e5]">{CHECK_COMMAND}</code>
          <span className="shrink-0 text-[#919191]">· 2 migrations not applied</span>
          {flashed === "step" && <span className="shrink-0 text-[#86efac]">· Copied</span>}
        </p>
        <div onContextMenu={openAt(replyItems)} className="flex flex-col gap-2.5 text-[14px] leading-[1.6] text-[#e5e5e5]">
          <p>
            The deploy failed because the database is two migrations behind production. Run this from the project root,
            then deploy again:
          </p>
          <div className="overflow-hidden rounded-lg border border-[#2e2e2e] bg-[#202020]">
            <div className="flex h-8 select-none items-center gap-2 border-b border-[#2e2e2e] pr-1 pl-3 font-mono text-[11.5px] text-[#919191]">
              <span>bash</span>
              <span className="ml-auto flex items-center gap-0.5 font-sans">
                <button type="button" onClick={() => setRanNote(true)} className={CODE_BUTTON}>
                  <Play className="h-[11px] w-[11px]" aria-hidden />
                  Run in terminal
                </button>
                <button
                  type="button"
                  onClick={() => take("code", "Copy on the code block in lpm", COMMAND)}
                  aria-label={flashed === "code" ? "Copied" : "Copy code"}
                  title="Copy"
                  className={`${CODE_BUTTON} w-6 justify-center px-0 ${flashed === "code" ? "text-[#86efac]" : ""}`}
                >
                  {flashed === "code" ? (
                    <Check className="h-[13px] w-[13px]" aria-hidden />
                  ) : (
                    <Copy className="h-[13px] w-[13px]" aria-hidden />
                  )}
                </button>
              </span>
            </div>
            <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[12.5px] leading-[1.55] whitespace-pre-wrap text-[#b1b9f9] [overflow-wrap:anywhere]">
              {COMMAND}
            </pre>
          </div>
          {ranNote && (
            <p role="status" className="-mt-1 text-[12px] leading-snug text-[#b3b3b3]">
              In lpm, Run in terminal opens a terminal with this typed at the prompt, for you to run.
            </p>
          )}
          <p>
            The full error is in the build log:{" "}
            <span className="text-[#60a5fa] underline [overflow-wrap:anywhere]">{LINK}</span>
          </p>
        </div>
        <div className="-ml-1.5 flex min-w-0 items-center gap-1">
          <button
            type="button"
            onClick={() => take("reply", "Copy under the reply in lpm", PLAIN_TEXT)}
            aria-label={flashed === "reply" ? "Copied" : "Copy"}
            title="Copy"
            className={`${ICON_BUTTON} ${flashed === "reply" ? "text-[#86efac]" : "text-[#b3b3b3] hover:text-[#e5e5e5]"}`}
          >
            {flashed === "reply" ? (
              <Check className="h-[13px] w-[13px]" aria-hidden />
            ) : (
              <Copy className="h-[13px] w-[13px]" aria-hidden />
            )}
          </button>
          <button
            type="button"
            onClick={openBelow}
            aria-label="More"
            aria-haspopup="menu"
            aria-expanded={!!menu?.more}
            title="More"
            className={`${ICON_BUTTON} text-[#919191] hover:text-[#e5e5e5]`}
          >
            <Ellipsis className="h-[13px] w-[13px]" aria-hidden />
          </button>
          <span role="status" className="ml-1 text-[11.5px]">
            {flashed === "reply" && <span className="text-[#86efac]">Copied</span>}
          </span>
          <span className="ml-auto truncate text-[11.5px] text-[#919191]">
            {session.model} · 4:31 PM
          </span>
        </div>
      </div>
      {menu && <ChatMenu items={menu.items} at={menu.at} onClose={closeMenu} />}
    </div>
  );
}
