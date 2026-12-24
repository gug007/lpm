import type { KeyboardEvent, ReactNode } from "react";
import type { ComposerImage, ComposerValue } from "../../composerValue";
import type { PromptItem } from "../../conversation/types";
import { isImeComposing } from "../../imeComposing";
import { clockLabel } from "../../sendLater/time";
import { useConversationScope, useConversationState } from "./conversationScope";
import { usePromptImages } from "./usePromptImages";

// The prompt as the composer holds it: each picture a chip ahead of the words.
function promptSeed(text: string, images: ComposerImage[]): ComposerValue {
  const chips = images.map((image) => `[Image #${image.token}]`);
  return { text: [...chips, text].filter(Boolean).join(" "), images, pending: false };
}

// A sent prompt open in the tab's composer where its bubble was, its pictures
// in it to keep or remove: sending it rewinds Claude Code to before the prompt,
// stopping it first if it's at work, and the edit takes the prompt's place;
// another agent gets it as a new prompt. Esc or Cancel puts the bubble back.
// The pictures show as they were while they're made ready.
export function ConversationPromptEdit({
  item,
  text,
  pictures,
  onClose,
}: {
  item: PromptItem;
  /** All it says, where the entry holds only its start. */
  text: string;
  pictures: ReactNode;
  onClose: () => void;
}) {
  const { composer, drafts } = useConversationScope();
  const resend = useConversationState((state) => state.resend);
  const kept = drafts.get(item.id);
  const images = usePromptImages(item, !kept);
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
  const seed = kept ?? (images && promptSeed(text, images));
  if (!seed) return pictures;
  return (
    <>
      <div onKeyDown={onKeyDown} className="w-full">
        {composer({
          seed,
          fresh: !kept,
          onChange: (value) => drafts.set(item.id, value),
          onDone: done,
          before: resend && (() => resend(item)),
        })}
      </div>
      <div className="flex items-center gap-2">
        <span className="text-[11px] text-[var(--text-muted)]">
          Editing your {item.at !== undefined && `${clockLabel(item.at)} `}prompt
          {resend && " · sending rewinds to here"} · esc to cancel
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
