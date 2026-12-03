import type { KeyboardEvent } from "react";
import type { PromptItem } from "../../conversation/types";
import { isImeComposing } from "../../imeComposing";
import { clockLabel } from "../../sendLater/time";
import { useConversationScope } from "./conversationScope";

// A sent prompt open in the tab's composer where its bubble was: sending it
// goes out as a new prompt, and Esc or Cancel puts the bubble back.
export function ConversationPromptEdit({ item, onClose }: { item: PromptItem; onClose: () => void }) {
  const { composer, drafts } = useConversationScope();
  const kept = drafts.get(item.id);
  const done = () => {
    drafts.delete(item.id);
    onClose();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || e.defaultPrevented || isImeComposing(e)) return;
    if (!(e.target instanceof Node && e.currentTarget.contains(e.target))) return;
    e.preventDefault();
    e.stopPropagation();
    done();
  };
  return (
    <>
      <div onKeyDown={onKeyDown} className="w-full">
        {composer({
          seed: kept ?? { text: item.text, images: [], pending: false },
          fresh: !kept,
          onChange: (value) => drafts.set(item.id, value),
          onDone: done,
        })}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-[var(--text-muted)]">
          Editing your {item.at !== undefined && `${clockLabel(item.at)} `}prompt · esc to cancel
        </span>
        <button
          type="button"
          onClick={done}
          className="h-6 rounded-md px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          Cancel
        </button>
      </div>
    </>
  );
}
