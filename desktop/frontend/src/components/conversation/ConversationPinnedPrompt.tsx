import { ArrowUp } from "lucide-react";
import type { PromptItem } from "../../conversation/types";
import { promptPreview } from "../../sendLater/preview";
import { clockLabel } from "../../sendLater/time";
import { COLUMN } from "./conversationScope";

// A prompt's own words on one line, without the lines it quotes.
const said = (text: string) => {
  const own = text
    .split("\n")
    .filter((line) => !/^\s*>/.test(line))
    .join(" ");
  return promptPreview(own.trim() ? own : text, 240);
};

// The prompt of the turn being read, once it has gone off the top: one line
// across the top of the chat, and a click goes back to it.
export function ConversationPinnedPrompt({
  item,
  zoom,
  onShow,
}: {
  item: PromptItem;
  zoom: number;
  onShow: () => void;
}) {
  return (
    <div className="absolute inset-x-0 top-0 border-b border-[color-mix(in_srgb,var(--text-primary)_9%,transparent)] bg-[var(--terminal-bg)] shadow-[0_6px_14px_-10px_rgba(0,0,0,0.5)]">
      <div className={COLUMN} style={{ zoom }}>
        <button
          type="button"
          onClick={onShow}
          title="Back to this prompt"
          className="group flex h-8 w-full min-w-0 items-center gap-2 text-left text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowUp size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text-primary)]" />
          <span className="min-w-0 flex-1 truncate">{said(item.text)}</span>
          {item.at !== undefined && (
            <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">{clockLabel(item.at)}</span>
          )}
        </button>
      </div>
    </div>
  );
}
