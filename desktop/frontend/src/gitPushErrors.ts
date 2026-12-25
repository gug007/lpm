import { GitPush, PullBranch } from "../bridge/commands";
import { DEFAULT_PULL_CONFIG, DEFAULT_PUSH_CONFIG, pullFlags, pushFlags } from "./gitOptions";
import { toastPullError } from "./gitPullErrors";
import { pulledAndPushedText, pushedText } from "./gitToastText";
import { toast } from "./notifications/toast";
import { announcePush } from "./pushNextSteps";
import type { ToastOptions } from "./notifications/types";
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

/** Pull the branch with the pull settings, then push it. */
export async function pullAndPush(projectPath: string, branch = "", autostash = false): Promise<void> {
  const again = (withAutostash = autostash) => () => void pullAndPush(projectPath, branch, withAutostash);
  const configured = getSettings().gitPull ?? DEFAULT_PULL_CONFIG;
  const pull = autostash ? { ...configured, autostash: true } : configured;
  const id = toast.loading("Pulling, then pushing", { description: branch || undefined });
  try {
    await PullBranch(projectPath, pull.strategy, pullFlags(pull));
  } catch (err) {
    toastPullError(err, { label: "Couldn't pull", id, retry: again(), retryWithAutostash: again(true) });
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
