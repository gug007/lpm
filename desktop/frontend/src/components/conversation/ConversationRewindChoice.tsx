import { memo } from "react";
import { plural } from "../../projectArchive";
import { relativeAgo } from "../../relativeTime";
import type { RewindChoice } from "../../conversation/rewindChoices";

interface ConversationRewindChoiceProps {
  choice: RewindChoice;
  active: boolean;
  onHover: (index: number) => void;
  onPick: (choice: RewindChoice) => void;
  index: number;
}

const firstLine = (text: string) => text.trim().split("\n", 1)[0];

export const rewindChoiceId = (index: number) => `rewind-choice-${index}`;

// A prompt to go back to before: its first line, when it was sent, and what the
// agent changed since, as Claude's own list says.
export const ConversationRewindChoice = memo(function ConversationRewindChoice({
  choice,
  active,
  onHover,
  onPick,
  index,
}: ConversationRewindChoiceProps) {
  const { item, changed } = choice;
  const when = item.at ? relativeAgo(Math.floor(item.at / 1000)) : "";
  const files = changed > 0 ? `${plural(changed, "file")} changed since` : "No code changes since";
  return (
    <div
      id={rewindChoiceId(index)}
      role="option"
      aria-selected={active}
      onMouseEnter={() => onHover(index)}
      onClick={() => onPick(choice)}
      className={`cursor-default rounded-lg px-2.5 py-2 transition-colors ${
        active ? "bg-[var(--bg-active)] ring-1 ring-inset ring-[var(--accent-blue)]" : "hover:bg-[var(--bg-hover)]"
      }`}
    >
      <div title={item.text} className="truncate text-[13px] text-[var(--text-primary)]">
        {firstLine(item.text)}
      </div>
      <div className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
        {when ? `${when} · ${files}` : files}
      </div>
    </div>
  );
});
