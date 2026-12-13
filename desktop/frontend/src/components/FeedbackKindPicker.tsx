import type { FeedbackKind } from "./feedbackDraft";

export interface FeedbackKindChoice {
  value: FeedbackKind;
  title: string;
  hint: string;
}

export function FeedbackKindPicker({
  choices,
  value,
  onPick,
}: {
  choices: readonly FeedbackKindChoice[];
  value: FeedbackKind | null;
  onPick: (kind: FeedbackKind) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Feedback type"
      className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)]/60 p-0.5"
    >
      {choices.map((choice) => {
        const selected = value === choice.value;
        return (
          <button
            key={choice.value}
            type="button"
            onClick={() => onPick(choice.value)}
            aria-pressed={selected}
            title={choice.hint}
            className={`h-7 rounded-md px-3 text-[12px] font-medium transition-colors ${
              selected
                ? "bg-[var(--bg-active)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.18)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            {choice.title}
          </button>
        );
      })}
    </div>
  );
}
