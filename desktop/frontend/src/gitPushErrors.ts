import { GitPush, GitPushRebasing, PullBranch } from "../bridge/commands";
import { DEFAULT_PULL_CONFIG, DEFAULT_PUSH_CONFIG, pullFlags, pushFlags } from "./gitOptions";
import { toastPullError } from "./gitPullErrors";
import { pulledAndPushedText, pushedText } from "./gitToastText";
import { toast } from "./notifications/toast";
import { announcePush } from "./pushNextSteps";
import type { ToastId, ToastOptions } from "./notifications/types";
import { getSettings } from "./store/settings";

// The backend ends the message for a push origin refused because it has
// commits we don't with this phrase (gitpush.rs).
const PULL_FIRST_HINT = "Pull first, then push";

export function offersPullFirst(err: unknown): boolean {
  return String(err).includes(PULL_FIRST_HINT);
}

type PushErrorToast = ToastOptions & { pullAndPush: () => void };

// Pushing again as it was would only be refused again, so a push origin is
// ahead of gets Pull and push instead of Retry.
export function toastPushError(err: unknown, message: string, { retry, pullAndPush, ...options }: PushErrorToast): void {
  const behind = offersPullFirst(err);
  toast.error(message, {
    ...options,
    retry: behind ? undefined : retry,
    action: behind ? { label: "Pull and push", onClick: pullAndPush } : options.action,
  });
}

// Which program is talking, in front of what it says.
const SPEAKER = /^(?:(?:ssh|remote|fatal|error):\s+)+/i;

/** Why a push failed, on one line of git's output: "Could not resolve hostname
 *  github.com". */
export function pushErrorReason(err: unknown): string {
  const lines = String(err).split("\n").map((line) => line.trim());
  const first = lines.find((line) => line && !/^warning:/i.test(line)) ?? String(err).trim();
  return first
    .replace(SPEAKER, "")
    .replace(/^unable to access '[^']*':\s+/, "")
    .replace(/^(Could not resolve hostname [^\s:]+):.*$/, "$1");
}

interface CommittedPush {
  projectPath: string;
  /** What is done already, to start the message: "Committed". */
  committed: string;
  flags: string[];
  id?: ToastId;
  /** Take in commits origin got meanwhile, as an Auto Commit does. */
  rebase?: boolean;
  /** Under the title once it's pushed. */
  description?: string;
}

/** Push what was just committed. When only that fails, Retry pushes again the
 *  same way: the commit is made, so it never commits twice. */
export async function pushCommitted(push: CommittedPush): Promise<void> {
  const { projectPath, committed, flags, id, rebase, description } = push;
  let rebased = false;
  try {
    if (rebase) rebased = (await GitPushRebasing(projectPath, flags)) as boolean;
    else await GitPush(projectPath, flags);
  } catch (err) {
    const text = String(err).trim();
    const reason = pushErrorReason(text);
    toastPushError(err, `${committed}, but not pushed`, {
      id,
      description: reason,
      details: reason === text ? undefined : text,
      retry: () => void pushCommitted({ ...push, id: toast.loading("Pushing") }),
      pullAndPush: () => void pullAndPush(projectPath),
    });
    return;
  }
  const done = rebased ? `${committed}, rebased onto new remote commits, and pushed` : `${committed} and pushed`;
  void announcePush(done, projectPath, { id, description });
}

/** Pull the branch with the pull settings, then push it. */
export async function pullAndPush(projectPath: string, branch = "", autostash = false): Promise<void> {
  const again = (withAutostash = autostash) => () => void pullAndPush(projectPath, branch, withAutostash);
  const configured = getSettings().gitPull ?? DEFAULT_PULL_CONFIG;
  const pull = autostash ? { ...configured, autostash: true } : configured;
  const id = toast.loading("Pulling, then pushing", { description: branch || undefined });
  try {
    await PullBranch(projectPath, pull.strategy, pullFlags(pull));
  } catch (err) {
    toastPullError(err, { label: "Couldn't pull", projectPath, id, retry: again(), retryWithAutostash: again(true) });
    return;
  }
  try {
    await GitPush(projectPath, pushFlags(getSettings().gitPush ?? DEFAULT_PUSH_CONFIG));
  } catch (err) {
    toastPushError(err, `Pulled, but couldn't push: ${err}`, { id, retry: again(), pullAndPush: again() });
    return;
  }
  void announcePush(pulledAndPushedText(branch), projectPath, { id });
}

/** Push the branch with the push settings, saying how it went. */
export async function pushBranch(projectPath: string, name: string, branch: string, ahead: number): Promise<void> {
  const id = toast.loading(`Pushing ${name}`, { description: branch });
  try {
    await GitPush(projectPath, pushFlags(getSettings().gitPush ?? DEFAULT_PUSH_CONFIG));
  } catch (err) {
    toastPushError(err, `Couldn't push ${name}: ${err}`, {
      id,
      retry: () => void pushBranch(projectPath, name, branch, ahead),
      pullAndPush: () => void pullAndPush(projectPath, branch),
    });
    return;
  }
  void announcePush(pushedText(ahead, branch), projectPath, { id });
}
