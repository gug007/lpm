import {
  BookmarkPlus,
  ChevronDown,
  Copy,
  Ellipsis,
  GitFork,
  History,
  Pencil,
  Reply,
  Volume2,
} from "lucide-react";
import type { ChatTurn } from "@/components/home/chat-view-data";

const PROMPT_ACTIONS = [Copy, Pencil, History, GitFork, BookmarkPlus];
const REPLY_ACTIONS = [Copy, Volume2, Reply, Ellipsis];

const ACTION = "flex h-6 w-6 shrink-0 items-center justify-center";

// One turn as the chat shows it, up to where it has got: the prompt (0), a row
// per finished step, then the reply.
export function ChatViewChatTurn({ turn, upto }: { turn: ChatTurn; upto: number }) {
  if (upto < 0) return null;
  const replied = upto > turn.steps.length;
  return (
    <>
      <div className="flex flex-col items-end gap-1 pl-[18%]">
        <p className="max-w-full rounded-[14px] bg-[#2e2e2e] px-3 py-[7px] text-[13.5px] leading-[1.45]">
          {turn.prompt}
        </p>
        <div className="flex items-center gap-1.5 text-[11px] text-[#a0a0a0]">
          <span className="flex gap-0.5">
            {PROMPT_ACTIONS.map((Icon, i) => (
              <span key={i} className={ACTION}>
                <Icon size={13} aria-hidden="true" />
              </span>
            ))}
          </span>
          {turn.asked}
        </div>
      </div>
      {turn.steps.slice(0, upto).map(({ icon: Icon, text, added, removed }) => (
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
      {replied && (
        <>
          <p className="text-sm leading-relaxed">{turn.reply}</p>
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
                1 file <span className="text-[#4ade80]">+{turn.added}</span>
                <span className="text-[#f87171]">−{turn.removed}</span>
                <ChevronDown size={11} aria-hidden="true" />
              </span>
              <span aria-hidden="true" className="max-sm:hidden">·</span>
              <span className="min-w-0 shrink-[3] truncate max-sm:hidden">Opus 5.5</span>
              <span aria-hidden="true" className="max-sm:hidden">·</span>
              <span className="min-w-0 shrink truncate max-sm:hidden">High</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">{turn.answered}</span>
            </p>
          </div>
        </>
      )}
    </>
  );
}
