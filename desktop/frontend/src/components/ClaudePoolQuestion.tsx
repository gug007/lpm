import { useState } from "react";
import { poolQuestionText, type PoolQuestion } from "../claudePoolQuestion";
import { accountLabel } from "../claudePoolText";
import { useAppStore } from "../store/app";
import type { ClaudePool, PoolView } from "../store/claudePool";
import type { ClaudeAccount } from "../types";
import { POOL_NOTE, POOL_NOTE_BUTTON } from "./claudePoolNoteStyle";
import { displayNameForProjectName } from "./ProjectNameDisplay";

interface ClaudePoolQuestionProps {
  question: PoolQuestion;
  pool: ClaudePool;
  // The machine it is about, by name; absent while this one is the only one.
  machine?: string;
  accounts?: ClaudeAccount[];
  now: number;
  onAccept: (views: PoolView[], to: string) => Promise<void>;
  onDismiss: (views: PoolView[]) => void;
}

/** The question before new sessions move to another account, once for every
 *  project it covers. */
export function ClaudePoolQuestion({
  question,
  pool,
  machine,
  accounts,
  now,
  onAccept,
  onDismiss,
}: ClaudePoolQuestionProps) {
  const projects = useAppStore((s) => s.projects);
  const [busy, setBusy] = useState(false);
  const nameOf = (project: string) => displayNameForProjectName(project, projects);
  const { title, body, allCovered } = poolQuestionText(question, pool, nameOf, now, accounts);

  const accept = async () => {
    setBusy(true);
    try {
      await onAccept(question.views, question.to);
    } finally {
      setBusy(false);
    }
  };

  // The countdowns would be read out every minute.
  return (
    <div className={`${POOL_NOTE} border-[color-mix(in_srgb,var(--accent-amber)_50%,var(--border))]`} role="status">
      {machine && (
        <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">{machine}</span>
      )}
      <span aria-live="off" className="font-semibold text-[var(--text-primary)]">
        {title}
      </span>
      <span aria-live="off" title={allCovered} className="text-[var(--text-secondary)]">
        {body}
      </span>
      <span className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={busy}
          className="max-w-full truncate rounded-md bg-[var(--text-primary)] px-2 py-0.5 text-[11px] font-medium text-[var(--bg-primary)] transition-opacity hover:opacity-85 disabled:opacity-50"
          onClick={() => void accept()}
        >
          Use {accountLabel(question.to, pool, accounts)}
        </button>
        <button
          type="button"
          disabled={busy}
          className={`${POOL_NOTE_BUTTON} disabled:opacity-50`}
          onClick={() => onDismiss(question.views)}
        >
          Not now
        </button>
      </span>
    </div>
  );
}
