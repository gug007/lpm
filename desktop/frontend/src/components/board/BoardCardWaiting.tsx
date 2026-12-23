import type { WaitingOn } from "../../conversation/waitingOn";
import { choiceClass } from "./boardChoice";

interface BoardCardWaitingProps {
  /** Null while its chat doesn't say, or shows it already. */
  waiting: WaitingOn | null;
  onReply: () => void;
  onOpen: () => void;
}

/** What an agent waits on in a tab this window hasn't opened: it can't be
 *  answered from the card, so Reply opens its chat ready to type in. */
export function BoardCardWaiting({ waiting, onReply, onOpen }: BoardCardWaitingProps) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--border)] px-3 py-2">
      {waiting && (
        <div className="max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-[11.5px] font-medium leading-snug text-[var(--text-primary)]">
          {waiting.question}
        </div>
      )}
      {waiting?.detail && (
        <div
          title={waiting.detail}
          className="line-clamp-3 break-words font-mono text-[10.5px] leading-snug text-[var(--text-secondary)]"
        >
          {waiting.detail}
        </div>
      )}
      <div className="flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onReply} className={choiceClass(true)}>
          Reply
        </button>
        <button type="button" onClick={onOpen} className={choiceClass(false)}>
          Open chat
        </button>
      </div>
    </div>
  );
}
