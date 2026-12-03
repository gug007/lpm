import { FAINT_FILL } from "./conversationScope";

const LINE = {
  strong: "bg-[var(--border)]",
  faint: FAINT_FILL,
} as const;

// A label between two rules, where the conversation breaks: a new day, or a
// long time away.
export function ConversationRule({ label, faint = false }: { label: string; faint?: boolean }) {
  const line = `h-px flex-1 ${faint ? LINE.faint : LINE.strong}`;
  return (
    <div
      role="separator"
      aria-label={label}
      className={`flex items-center gap-2.5 py-0.5 text-[11px] ${
        faint ? "font-medium text-[var(--text-muted)]" : "font-semibold text-[var(--text-secondary)]"
      }`}
    >
      <span className={line} />
      {label}
      <span className={line} />
    </div>
  );
}
