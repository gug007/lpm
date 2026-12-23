import { memo } from "react";
import { LoaderCircle } from "lucide-react";
import { CHAT_TURNS } from "@/components/home/chat-view-data";
import { ChatViewChatTurn } from "@/components/home/chat-view-chat-turn";
import { ChatViewWindow } from "@/components/home/chat-view-window";

type Props = {
  draft: string;
  turn2: number;
  busy: boolean;
  focus: boolean;
};

export const ChatViewChat = memo(function ChatViewChat({ draft, turn2, busy, focus }: Props) {
  return (
    <ChatViewWindow view="chat">
      <div className="flex min-h-0 flex-1 flex-col justify-end gap-2.5 overflow-hidden px-4 pb-2.5 pt-3.5">
        <ChatViewChatTurn turn={CHAT_TURNS[0]} upto={CHAT_TURNS[0].steps.length + 1} />
        <ChatViewChatTurn turn={CHAT_TURNS[1]} upto={turn2} />
        {busy && (
          <p className="flex items-center gap-2 text-[12.5px] leading-[1.4] text-[#a0a0a0]">
            <LoaderCircle size={13} aria-hidden="true" className="shrink-0 animate-spin text-[#d97757]" />
            Working…
          </p>
        )}
      </div>
      <div
        className={`mx-3 mb-3 shrink-0 rounded-[10px] border bg-[#222] px-3 py-2 text-[13px] transition-colors ${
          focus || draft ? "border-[#5b5b5b]" : "border-[#333]"
        }`}
      >
        {draft || focus ? (
          <span className="text-[#ececec]">
            {draft}
            <span className="ml-px inline-block h-[15px] w-px translate-y-[3px] bg-[#ececec]" />
          </span>
        ) : (
          <span className="text-[#9a9a9a]">Reply to Claude…</span>
        )}
      </div>
    </ChatViewWindow>
  );
});
