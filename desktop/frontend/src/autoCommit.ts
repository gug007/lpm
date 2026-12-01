import { firstLine } from "./autoPR";
import { toast } from "./notifications/toast";
import { GitPushRebasing } from "../bridge/commands";
import { commitChecked } from "./commitHook";
import { showCommitHookToast } from "./commitHookToast";
import { getSettings } from "./store/settings";
import { DEFAULT_PUSH_CONFIG, pushFlags } from "./gitOptions";
import { aiLimitStop, type AIRetry } from "./aiLimit";
import { aiLimitAutoRetry, toastAIError } from "./aiLimitToast";
import type { ToastId } from "./notifications/types";

interface AutoCommitOptions {
  projectName: string;
  projectPath: string;
  paths: string[];
  andPush: boolean;
  /** Writes the message; `retry` is a run after a limit, on another account,
   *  agent or model. */
  generate: (retry?: AIRetry) => Promise<string>;
  /** Commit with `--no-verify`: only from a hook failure's Commit without hooks. */
  skipHooks?: boolean;
  // The agents installed where it runs, for the way on after a limit.
  installed?: Record<string, boolean>;
  // A retry: its toast, and the way it runs.
  id?: ToastId;
  retry?: AIRetry;
}

export async function runAutoCommit(opts: AutoCommitOptions): Promise<void> {
  const { projectName, projectPath, paths, andPush, generate } = opts;
  const title = `${andPush ? "Committing and pushing" : "Committing"} ${projectName}`;
  const steps = andPush ? 3 : 2;
  const by = opts.retry && `${opts.retry.account ? "on" : "with"} ${opts.retry.by}`;
  const writing = by ? `Writing the commit message ${by}` : "Writing the commit message";
  const id = toast.loading(title, { id: opts.id, description: writing, progress: { step: 0, steps } });
  try {
    const msg = (await generate(opts.retry))?.trim();
    if (!msg) throw new Error("empty commit message");
    toast.loading(title, { id, description: "Committing", progress: { step: 1, steps } });
    const failure = await commitChecked({ cwd: projectPath, message: msg, files: paths, skipHooks: opts.skipHooks });
    if (failure) {
      showCommitHookToast(id, { projectName, message: msg, paths, failure }, (skipHooks) =>
        void runAutoCommit({ ...opts, id: undefined, retry: undefined, generate: async () => msg, skipHooks }),
      );
      return;
    }
    if (!andPush) {
      toast.success(`${projectName}: committed`, { id, description: firstLine(msg) });
      return;
    }
    toast.loading(title, { id, description: "Pushing", progress: { step: 2, steps } });
    const cfg = getSettings().gitPush ?? DEFAULT_PUSH_CONFIG;
    const rebased = (await GitPushRebasing(projectPath, pushFlags(cfg))) as boolean;
    toast.success(
      rebased
        ? `${projectName}: committed, rebased onto new remote commits, and pushed`
        : `${projectName}: committed and pushed`,
      { id, description: firstLine(msg) },
    );
  } catch (err) {
    const stop = aiLimitStop(err);
    const again = (retry: AIRetry) => void runAutoCommit({ ...opts, id, retry });
    const auto = stop && !opts.retry ? aiLimitAutoRetry(stop, opts.installed ?? {}) : null;
    if (auto) {
      again(auto);
      return;
    }
    toastAIError(err, `Couldn't ${andPush ? "commit and push" : "commit"} ${projectName}: ${err}`, {
      id,
      installed: opts.installed,
      retry: again,
    });
  }
}
