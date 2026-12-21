import { useState, type KeyboardEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { GitShowPrefix, ReplyToReviewThread, ResolveReviewThread } from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { joinAbs, normalizePath } from "../path";
import { isMac } from "../platform";
import { relativeTime } from "../relativeTime";
import { openFileViewer } from "../store/fileViewer";
import type { ReviewThread } from "../types";

const ACTION =
  "rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50";
const SEND_KEY = isMac ? "⌘↩" : "Ctrl+Enter";

/** One open review comment on the PR card: who said what where, its replies,
 *  and replying to it or resolving it on GitHub (or GitLab). */
export function PrReviewThreadItem({
  thread,
  projectPath,
  number,
  site,
  onResolved,
  onReplied,
  onClose,
}: {
  thread: ReviewThread;
  projectPath: string;
  number: number;
  site: string;
  onResolved: (id: string) => void;
  onReplied: () => void;
  onClose: () => void;
}) {
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState<"reply" | "resolve" | null>(null);
  const [first, ...replies] = thread.comments;
  const place = thread.line ? `${thread.path}:${thread.line}` : thread.path;

  // GitHub names a file from the top of the repository, which the project's
  // folder may sit below.
  const openFile = async () => {
    onClose();
    const prefix = String((await GitShowPrefix(projectPath).catch(() => "")) ?? "");
    const toTop = "../".repeat(prefix.split("/").length - 1);
    openFileViewer({
      absPath: normalizePath(joinAbs(projectPath, toTop + thread.path)),
      line: thread.line ?? 0,
      col: thread.line ? 1 : 0,
      projectRoot: projectPath,
    });
  };

  const send = () => {
    if (!draft.trim() || busy) return;
    setBusy("reply");
    ReplyToReviewThread(projectPath, number, thread.id, draft)
      .then(() => {
        setDraft("");
        setReplying(false);
        onReplied();
      })
      .catch((err: unknown) => toast.error(`Couldn't reply on ${site}`, { description: String(err) }))
      .finally(() => setBusy(null));
  };

  const resolve = () => {
    setBusy("resolve");
    ResolveReviewThread(projectPath, number, thread.id)
      .then(() => onResolved(thread.id))
      .catch((err: unknown) => {
        setBusy(null);
        toast.error(`Couldn't resolve it on ${site}`, { description: String(err) });
      });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && (isMac ? e.metaKey : e.ctrlKey)) {
      e.preventDefault();
      send();
    } else if (e.key === "Escape") {
      e.stopPropagation();
      setReplying(false);
    }
  };

  return (
    <li className="rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 py-2">
      <div className="flex min-w-0 items-baseline gap-2 text-[11px]">
        <span className="shrink-0 font-medium text-[var(--text-primary)]">{first.author}</span>
        {thread.path && (
          <button
            type="button"
            onClick={openFile}
            title={`Open ${place}`}
            className="ml-auto min-w-0 truncate font-mono text-[10.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:underline"
          >
            {place}
          </button>
        )}
      </div>
      {thread.outdated && <div className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">On lines that have changed since</div>}
      <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-[11.5px] leading-snug text-[var(--text-secondary)]">
        {first.body}
      </p>
      {replies.map((reply, i) => (
        <p
          key={i}
          className="mt-1.5 line-clamp-3 whitespace-pre-wrap break-words border-l-2 border-[var(--border)] pl-2 text-[11px] leading-snug text-[var(--text-secondary)]"
        >
          <span className="font-medium text-[var(--text-primary)]">{reply.author}</span>{" "}
          <span className="text-[var(--text-muted)]">{relativeTime(Date.parse(reply.createdAt) / 1000)}</span>{" "}
          {reply.body}
        </p>
      ))}
      {replying ? (
        <div className="mt-2">
          <textarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            placeholder={`Reply to ${first.author}`}
            aria-label={`Reply to ${first.author}`}
            className="w-full resize-y rounded border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-1 text-[11.5px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)]"
          />
          <div className="mt-1 flex items-center gap-1">
            <span className="text-[10px] text-[var(--text-muted)]">{SEND_KEY} to send</span>
            <button type="button" onClick={() => setReplying(false)} className={`${ACTION} ml-auto`}>
              Cancel
            </button>
            <button
              type="button"
              onClick={send}
              disabled={!draft.trim() || busy !== null}
              className="flex items-center gap-1 rounded bg-[var(--accent-blue)] px-2 py-0.5 text-[11px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              {busy === "reply" && <LoaderCircle size={11} className="animate-spin" />}
              Reply
            </button>
          </div>
        </div>
      ) : (
        <div className="-ml-1.5 mt-1.5 flex items-center gap-0.5">
          <button type="button" onClick={() => setReplying(true)} disabled={busy !== null} className={ACTION}>
            Reply
          </button>
          <button type="button" onClick={resolve} disabled={busy !== null} className={`${ACTION} flex items-center gap-1`}>
            {busy === "resolve" && <LoaderCircle size={11} className="animate-spin" />}
            Resolve
          </button>
        </div>
      )}
    </li>
  );
}
