import { accountLabel } from "../claudePoolText";
import { usePoolQuestions } from "../hooks/usePoolQuestions";
import type { ClaudePool, PoolView } from "../store/claudePool";
import type { ClaudeAccount } from "../types";
import { POOL_NOTE, POOL_NOTE_BUTTON } from "./claudePoolNoteStyle";
import { ClaudePoolQuestion } from "./ClaudePoolQuestion";

interface Props {
  pool: ClaudePool;
  // Suggestions put off, by pool key.
  dismissed: Record<string, string>;
  // The machine these are from, by name; absent while this one is the only one.
  machine?: string;
  // That machine's accounts, which name its pool's members.
  accounts?: ClaudeAccount[];
  // The sidebar is open.
  seen: boolean;
  onAccept: (views: PoolView[], to: string) => Promise<void>;
  onDismiss: (views: PoolView[]) => void;
  // Reads the pool again.
  onRefresh: () => void;
  onOpenSettings: () => void;
}

/** One machine's notes from account switching: in ask mode, the question before
 *  new sessions move to another account; in any mode, why switching is paused. */
export function ClaudePoolNotes({
  pool,
  dismissed,
  machine,
  accounts,
  seen,
  onAccept,
  onDismiss,
  onRefresh,
  onOpenSettings,
}: Props) {
  const { questions, now } = usePoolQuestions(pool, dismissed, seen, onRefresh);
  if (!pool.active) return null;

  if (pool.paused) {
    return (
      <div className={`${POOL_NOTE} border-[color-mix(in_srgb,var(--accent-red)_45%,var(--border))]`} role="status">
        {machine && (
          <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
            {machine}
          </span>
        )}
        <span className="font-semibold text-[var(--text-primary)]">Account switching is paused</span>
        <span className="text-[var(--text-secondary)]">
          {pool.paused === "hold"
            ? `${accountLabel(pool.held ?? "", pool, accounts)} was put on hold. New sessions stay where they are until you turn switching back on.`
            : "Usage readings are off, so lpm can't tell when an account is close to a limit."}
        </span>
        <span>
          <button type="button" className={POOL_NOTE_BUTTON} onClick={onOpenSettings}>
            Open settings
          </button>
        </span>
      </div>
    );
  }

  return (
    <>
      {questions.map((question) => (
        <ClaudePoolQuestion
          key={question.id}
          question={question}
          pool={pool}
          machine={machine}
          accounts={accounts}
          now={now}
          onAccept={onAccept}
          onDismiss={onDismiss}
        />
      ))}
    </>
  );
}
