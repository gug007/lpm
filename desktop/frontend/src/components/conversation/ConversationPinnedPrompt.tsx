import { useContext, useMemo } from "react";
import { ArrowUp, Video } from "lucide-react";
import type { PromptItem } from "../../conversation/types";
import { inOwnWords } from "../../conversation/ownWords";
import { promptLabel } from "../../conversation/promptLabel";
import { clockLabel } from "../../sendLater/time";
import { ConversationPinsChip } from "./ConversationPinsChip";
import { ConversationPromptList, type ListedPrompt } from "./ConversationPromptList";
import { ConversationPromptStep } from "./ConversationPromptStep";
import { COLUMN, ConversationScopeContext, HAIRLINE } from "./conversationScope";
import type { ChatPins } from "./useChatPins";

// One line across the top of the chat: the prompt of the turn being read, which
// a click goes back to, the chat's pins, the list of its prompts and the way to
// those around this one.
export function ConversationPinnedPrompt({
  item,
  pins,
  steps,
  prompts,
  zoom,
  onShow,
  onStep,
  onGo,
}: {
  /** None in a chat with pins and no prompt. */
  item?: PromptItem;
  /** Given while there are any. */
  pins?: ChatPins;
  /** Which way there's a prompt to step to; absent with a single one. */
  steps?: { before: boolean; after: boolean };
  /** Every prompt loaded, to pick from beside the steps. */
  prompts: ListedPrompt[];
  zoom: number;
  onShow: () => void;
  onStep: (by: 1 | -1) => void;
  /** To the prompt in that row. */
  onGo: (row: string) => void;
}) {
  const own = useContext(ConversationScopeContext)?.own;
  const text = item && inOwnWords(item, own).text;
  const said = useMemo(() => (text === undefined ? undefined : promptLabel(text)), [text]);
  return (
    <div
      data-prompt-line
      data-find-skip
      className={`absolute inset-x-0 top-0 border-b bg-[var(--terminal-bg)] shadow-[0_6px_14px_-10px_rgba(0,0,0,0.5)] ${HAIRLINE}`}
    >
      <div className={COLUMN} style={{ zoom }}>
        <div className="@container flex h-8 min-w-0 items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
          {item ? (
            <button
              type="button"
              onClick={onShow}
              title="Back to this prompt"
              className="group flex h-full min-w-0 flex-1 items-center gap-2 text-left hover:text-[var(--text-primary)]"
            >
              <ArrowUp size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text-primary)]" />
              {said?.video && <Video size={12} aria-label="Video" className="-mr-0.5 shrink-0 text-[var(--accent-violet-text)]" />}
              <span className="min-w-0 truncate">{said?.label}</span>
            </button>
          ) : (
            <span className="flex-1" />
          )}
          {pins && <ConversationPinsChip pins={pins} />}
          {item?.at !== undefined && (
            <span className="hidden shrink-0 text-[11px] tabular-nums text-[var(--text-muted)] @min-[360px]:inline">
              {clockLabel(item.at)}
            </span>
          )}
          {steps && (
            <span className={`-mr-1.5 flex shrink-0 items-center border-l pl-1.5 ${HAIRLINE}`}>
              <ConversationPromptList prompts={prompts} reading={item?.id} onGo={onGo} />
              <ConversationPromptStep by={-1} enabled={steps.before} onStep={onStep} />
              <ConversationPromptStep by={1} enabled={steps.after} onStep={onStep} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
