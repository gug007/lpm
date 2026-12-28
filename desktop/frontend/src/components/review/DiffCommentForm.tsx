import { useLayoutEffect, useRef } from "react";
import { isImeComposing } from "../../imeComposing";
import { hasPrimaryMod } from "../../keyEvents";
import { isPullNotes } from "../../pullReview";
import { enterHint } from "../../shortcutHints";
import { takeFocus, useReviewComments } from "../../store/reviewComments";
import { BTN_PRIMARY_TONE } from "../ui/buttons";

function fitHeight(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  if (el.scrollHeight > 0) el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
}

const BUTTON = "h-6 rounded-md px-2.5 text-[11.5px] font-medium transition-colors";

// The box a comment is typed in: ⌘↵ (Ctrl+Enter) keeps it, Esc lets it go.
export function DiffCommentForm({
  project,
  id,
  draft,
  label,
  saved,
}: {
  project: string;
  id: string;
  draft: string;
  label: string;
  saved: boolean;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  // A box in a diff is drawn before the editor puts it on the page, where it
  // can't be measured or focused yet: wait for it to be there.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const focus = takeFocus(id, el);
    let frame = 0;
    let tries = 0;
    const settle = () => {
      if (el.offsetHeight === 0) {
        if (++tries < 30) frame = requestAnimationFrame(settle);
        return;
      }
      fitHeight(el);
      if (!focus) return;
      el.focus({ preventScroll: true });
      el.setSelectionRange(el.value.length, el.value.length);
    };
    settle();
    return () => cancelAnimationFrame(frame);
  }, [id]);
  useLayoutEffect(() => fitHeight(field.current), [draft]);
  const { type, save, cancel } = useReviewComments.getState();
  const forPull = isPullNotes(project);
  return (
    <div className="flex flex-col gap-1.5 p-2">
      <textarea
        ref={field}
        value={draft}
        rows={2}
        placeholder={forPull ? `Note on ${label}, sent with your review` : `Comment on ${label} for the agent`}
        aria-label={`${forPull ? "Note" : "Comment"} on ${label}`}
        onChange={(e) => type(id, e.target.value)}
        onKeyDown={(e) => {
          if (isImeComposing(e)) return;
          if (e.key === "Escape") {
            // Only the box closes, not a dialog the diff is in.
            e.preventDefault();
            e.stopPropagation();
            cancel(project, id);
          } else if (e.key === "Enter" && hasPrimaryMod(e)) {
            e.preventDefault();
            save(project, id);
          }
        }}
        className="w-full resize-none rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-1.5 text-[12.5px] leading-[1.45] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)]"
      />
      <div className="flex items-center gap-1.5">
        <span className="flex-1 text-[11px] text-[var(--text-muted)]">{enterHint({ meta: true })} to save</span>
        <button
          type="button"
          onClick={() => cancel(project, id)}
          className={`${BUTTON} text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`}
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={draft.trim() === ""}
          onClick={() => save(project, id)}
          className={`${BUTTON} ${BTN_PRIMARY_TONE} disabled:opacity-40`}
        >
          {saved ? "Save" : forPull ? "Add note" : "Comment"}
        </button>
      </div>
    </div>
  );
}
