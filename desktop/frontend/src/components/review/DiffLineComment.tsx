import { Pencil, Trash2 } from "lucide-react";
import { isPullNotes } from "../../pullReview";
import { commentLines } from "../../reviewComments";
import { useReviewComments } from "../../store/reviewComments";
import { DiffCommentForm } from "./DiffCommentForm";

const ICON_BUTTON =
  "flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

// A comment under the lines it's about: saved, or open for typing.
export function DiffLineComment({ project, id }: { project: string; id: string }) {
  const comment = useReviewComments((s) => s.byProject[project]?.find((c) => c.id === id));
  const draft = useReviewComments((s) => s.drafts[id]);
  if (!comment) return null;
  const label = commentLines(comment);
  const forPull = isPullNotes(project);
  const what = forPull ? "note" : "comment";
  return (
    <div className="max-w-[640px] overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] font-sans text-[12.5px] shadow-sm">
      {draft !== undefined ? (
        <DiffCommentForm project={project} id={id} draft={draft} label={label} saved={comment.body !== ""} />
      ) : (
        <div className="flex gap-2 py-1.5 pl-2.5 pr-1">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium text-[var(--text-muted)]">{forPull ? "Your note" : "You"} · {label}</div>
            <p className="m-0 select-text whitespace-pre-wrap break-words leading-[1.45] text-[var(--text-primary)]">
              {comment.body}
            </p>
          </div>
          <button
            type="button"
            aria-label={`Edit ${what}`}
            title="Edit"
            onClick={(e) =>
              useReviewComments.getState().edit(project, id, e.currentTarget.closest("[data-code-rows]") ?? undefined)
            }
            className={ICON_BUTTON}
          >
            <Pencil size={12} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Delete ${what}`}
            title="Delete"
            onClick={() => useReviewComments.getState().remove(project, id)}
            className={ICON_BUTTON}
          >
            <Trash2 size={12} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
