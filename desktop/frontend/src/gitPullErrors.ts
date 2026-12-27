import { toast } from "./notifications/toast";
import type { ToastId } from "./notifications/types";
import { openConflicts, undoPullAction } from "./pullConflict";

// The backend ends the message for a pull blocked by uncommitted changes that
// autostash would carry over with this phrase (gitconflict.rs).
const AUTOSTASH_HINT = "pull with autostash";

export function offersAutostash(err: unknown): boolean {
  return String(err).includes(AUTOSTASH_HINT);
}

// A pull that went through but left conflicts says so itself ("Pulled, but…"),
// so it doesn't get the "failed" prefix.
export function pullErrorText(err: unknown, label: string, project?: string): string {
  const text = String(err);
  if (!text.startsWith("Pulled")) return `${label}: ${text}`;
  return project ? `${project}: ${text}` : text;
}

/** The part of a pull's message that names its conflicts, without the way out
 *  the backend spells out for clients that have no buttons for it; null for any
 *  other failure (gitconflict.rs). */
export function pullConflictText(err: unknown): string | null {
  return /^The pull stopped on conflicts in .+?\.(?= Resolve )/s.exec(String(err))?.[0] ?? null;
}

const landedWithConflicts = (err: unknown) => /^Pulled, but .*conflict/s.test(String(err));

interface PullErrorToast {
  label: string;
  projectPath: string;
  // The project, when the toast has to name it.
  project?: string;
  id?: ToastId;
  // Opens the conflicts where the window asking has its own dialog for them.
  resolve?: () => void;
  retry?: () => void;
  retryWithAutostash?: () => void;
}

// Pulling again as it was would only fail the same way after conflicts, which
// are resolved or undone, and after local changes in the way, which autostash
// carries over.
export function toastPullError(
  err: unknown,
  { label, projectPath, project, id, resolve, retry, retryWithAutostash }: PullErrorToast,
): void {
  const action = { label: "Resolve conflicts…", onClick: resolve ?? (() => openConflicts(projectPath)) };
  const conflicts = pullConflictText(err);
  if (conflicts) {
    toast.error(`${label}: ${conflicts}`, { id, copy: null, action, actions: [undoPullAction(projectPath)] });
    return;
  }
  if (landedWithConflicts(err)) {
    toast.error(pullErrorText(err, label, project), { id, copy: null, action });
    return;
  }
  const autostash = !!retryWithAutostash && offersAutostash(err);
  toast.error(pullErrorText(err, label, project), {
    id,
    retry: autostash ? undefined : retry,
    action: autostash ? { label: "Pull with autostash", onClick: retryWithAutostash } : undefined,
  });
}
