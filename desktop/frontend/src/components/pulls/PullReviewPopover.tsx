import { count } from "../../count";
import { isImeComposing } from "../../imeComposing";
import { hasPrimaryMod } from "../../keyEvents";
import { PULL_VERDICTS, pullNotesKey, reviewMissing } from "../../pullReview";
import { EMPTY_DRAFT, usePullReview, type ReviewedPull } from "../../store/pullReview";
import { useReviewComments, useSavedCount } from "../../store/reviewComments";
import { BTN_PRIMARY, BTN_QUIET } from "../ui/buttons";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { FIELD_CLASS } from "../ui/fields";
import { PullVerdictOption } from "./PullVerdictOption";

interface PullReviewPopoverProps {
  anchor: HTMLElement;
  pull: ReviewedPull;
  head: string;
  mine: boolean;
  onClose: () => void;
}

const WIDTH = 340;

/** Your review of a pull request: a message, the notes left on its lines, and
 *  what you make of it. On your own, GitHub takes a comment only. */
export function PullReviewPopover({ anchor, pull, head, mine, onClose }: PullReviewPopoverProps) {
  const key = pullNotesKey(pull.root, pull.number);
  const draft = usePullReview((s) => s.drafts[key]) ?? EMPTY_DRAFT;
  const { edit, submit } = usePullReview.getState();
  const notes = useSavedCount(key);
  const unsaved = useReviewComments(
    (s) => (s.byProject[key] ?? []).filter((c) => c.body === "" && s.drafts[c.id]?.trim()).length,
  );
  const verdict = mine ? "comment" : draft.verdict;
  const choice = PULL_VERDICTS.find((v) => v.id === verdict);
  const missing = reviewMissing(verdict, draft.body, notes);
  const send = async () => {
    if (!missing && (await submit(pull, verdict, head))) onClose();
  };
  const close = () => {
    if (!draft.sending) onClose();
  };

  return (
    <ContextMenuShell anchor={anchor} align="end" minWidth={WIDTH} onClose={close}>
      <div
        role="dialog"
        aria-label={`Review pull request #${pull.number}`}
        style={{ width: WIDTH }}
        className="flex flex-col gap-2.5 px-3.5 py-2.5"
      >
        <div className="text-[13px] font-semibold text-[var(--text-primary)]">Review #{pull.number}</div>
        <textarea
          autoFocus
          value={draft.body}
          rows={3}
          disabled={draft.sending}
          aria-label="Your message"
          placeholder={choice?.placeholder}
          onChange={(e) => edit(key, { body: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || !hasPrimaryMod(e) || isImeComposing(e)) return;
            e.preventDefault();
            void send();
          }}
          className={`${FIELD_CLASS} max-h-60 min-h-[72px] resize-y px-2.5 py-2 leading-[1.45]`}
        />
        {notes > 0 && (
          <p className="text-[12px] text-[var(--text-secondary)]">
            {count(notes, "line note goes", "line notes go")} with it.
          </p>
        )}
        {unsaved > 0 && (
          <p className="text-[12px] text-[var(--accent-amber-text)]">
            {count(unsaved, "note you started isn't", "notes you started aren't")} added yet, so{" "}
            {unsaved === 1 ? "it stays" : "they stay"} here.
          </p>
        )}
        {mine ? (
          <p className="text-[12px] text-[var(--text-secondary)]">
            This is your pull request, so GitHub takes a comment but not an approval.
          </p>
        ) : (
          <fieldset disabled={draft.sending} className="flex flex-col">
            <legend className="sr-only">Your verdict</legend>
            {PULL_VERDICTS.map((option) => (
              <PullVerdictOption
                key={option.id}
                name={`verdict:${key}`}
                option={option}
                picked={option.id === verdict}
                onPick={() => edit(key, { verdict: option.id })}
              />
            ))}
          </fieldset>
        )}
        {draft.error && (
          <p role="alert" className="select-text text-[12px] leading-snug text-[var(--accent-red-text)]">
            {draft.error}
          </p>
        )}
        <div className="flex items-center justify-end gap-1.5">
          <button type="button" disabled={draft.sending} onClick={onClose} className={BTN_QUIET}>
            Cancel
          </button>
          <button
            type="button"
            disabled={!!missing || draft.sending}
            title={missing || undefined}
            onClick={() => void send()}
            className={BTN_PRIMARY}
          >
            {draft.sending ? "Sending…" : "Submit review"}
          </button>
        </div>
      </div>
    </ContextMenuShell>
  );
}
