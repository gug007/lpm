import { commandParts, type CommandPart } from "./confirmCommand";
import type { ActionInfo } from "../../types";

const COLOR: Record<NonNullable<CommandPart["from"]>, string> = {
  answer: "text-[var(--accent-cyan-text)]",
  question: "text-[var(--text-muted)]",
};

/** What an action's form runs, filled in as its questions are answered. */
export function CommandPreview({ action, values }: { action: ActionInfo; values: Record<string, string> }) {
  const parts = commandParts(action, values);
  if (parts.length === 0) return null;
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <span className="text-[11px] text-[var(--text-secondary)]">Runs</span>
      <code className="block max-h-28 select-text overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 py-2 font-mono text-[12px] leading-[1.6] text-[var(--text-primary)]">
        {parts.map(({ text, from }, i) => (
          <span key={i} className={from && COLOR[from]}>
            {text}
          </span>
        ))}
      </code>
    </div>
  );
}
