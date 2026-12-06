"use client";

import { useState } from "react";
import { ReplyBody } from "./reply-body";
import { ReplyFooter } from "./reply-footer";
import type { ChatSession, Turn } from "./session-chat";
import { WorkFold } from "./work-fold";

export function ChatTurn({
  turn,
  session,
  onQuote,
}: {
  turn: Turn;
  session: ChatSession;
  onQuote: (text: string) => void;
}) {
  const [filesOpen, setFilesOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex justify-end">
        <p className="max-w-[82%] rounded-[18px] bg-[#2f2f2f] px-3.5 py-2 text-[14px] leading-[1.45]">{turn.prompt}</p>
      </div>
      <WorkFold worked={turn.worked} steps={turn.steps} />
      <ReplyBody reply={turn.reply} />
      <ReplyFooter
        turn={turn}
        session={session}
        filesOpen={filesOpen}
        onFiles={() => setFilesOpen(!filesOpen)}
        onQuote={onQuote}
      />
      {filesOpen && (
        <ul className="overflow-hidden rounded-xl bg-[#242424]">
          {turn.files.map((file, i) => (
            <li
              key={file.path}
              className={`flex h-[30px] items-center gap-2 px-3 font-mono text-[12px] text-[#b3b3b3] ${i > 0 ? "border-t border-[#2d2d2d]" : ""}`}
            >
              <span className="min-w-0 truncate">{file.path}</span>
              <span className="flex-1" />
              <span className="text-[#4ade80]">+{file.added}</span>
              {file.removed > 0 && <span className="text-[#f87171]">−{file.removed}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
