import { firstLine } from "./autoPR";
import { toast } from "./notifications/toast";
import { GitPushRebasing } from "../bridge/commands";
import { commitChecked } from "./commitHook";
import { leavesSome, lostTicksText, rereadPicks, toPickedParts, type FilePick } from "./commitParts";
import { showCommitHookToast } from "./commitHookToast";
import { getSettings } from "./store/settings";
import { useAppStore } from "./store/app";
import { displayNameForProjectName } from "./components/ProjectNameDisplay";
import { DEFAULT_PUSH_CONFIG, pushFlags } from "./gitOptions";
import { announcePush } from "./pushNextSteps";
import { aiLimitStop, type AIRetry } from "./aiLimit";
import { aiLimitAutoRetry, toastAIError } from "./aiLimitToast";
import type { ToastId } from "./notifications/types";

interface AutoCommitOptions {
  projectName: string;
  projectPath: string;
  /** The files that go in whole. */
  paths: string[];
  /** Files with only some changes ticked. */
  picks?: FilePick[];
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
  const { projectName, projectPath, paths, picks = [], andPush, generate } = opts;
  const shown = displayNameForProjectName(projectName, useAppStore.getState().projects);
  const title = `${andPush ? "Committing and pushing" : "Committing"} ${shown}`;
  const steps = andPush ? 3 : 2;
  const by = opts.retry && `${opts.retry.account ? "on" : "with"} ${opts.retry.by}`;
  const writing = by ? `Writing the commit message ${by}` : "Writing the commit message";
  const id = toast.loading(title, { id: opts.id, description: writing, progress: { step: 0, steps } });
  try {
    const msg = (await generate(opts.retry))?.trim();
    if (!msg) throw new Error("AI sent back no commit message. Try again.");
    toast.loading(title, { id, description: "Committing", progress: { step: 1, steps } });
    const failure = await commitChecked({
      cwd: projectPath,
      message: msg,
      files: paths,
      parts: picks.map(toPickedParts),
      skipHooks: opts.skipHooks,
    });
    if (failure) {
      const partial = new Set(picks.filter(leavesSome).map((pick) => pick.path));
      const all = [...paths, ...picks.map((pick) => pick.path)];
      showCommitHookToast(id, { projectName, message: msg, paths: all, partial, failure }, async (skipHooks) => {
        // The files the hook rewrote are read again, and their ticks go along.
        const again = await rereadPicks(projectPath, picks, "place");
        if (again.lost.length > 0) toast.error(`Couldn't commit ${shown}: ${lostTicksText(again.lost)}`);
        else
          void runAutoCommit({
            ...opts,
            picks: again.picks,
            id: undefined,
            retry: undefined,
            generate: async () => msg,
            skipHooks,
          });
      });
      return;
    }
    if (!andPush) {
      toast.success(`${shown}: committed`, { id, description: firstLine(msg) });
      return;
    }
    toast.loading(title, { id, description: "Pushing", progress: { step: 2, steps } });
    const cfg = getSettings().gitPush ?? DEFAULT_PUSH_CONFIG;
    const rebased = (await GitPushRebasing(projectPath, pushFlags(cfg))) as boolean;
    void announcePush(
      rebased
        ? `${shown}: committed, rebased onto new remote commits, and pushed`
        : `${shown}: committed and pushed`,
      projectPath,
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
    toastAIError(err, `Couldn't ${andPush ? "commit and push" : "commit"} ${shown}: ${err}`, {
      id,
      installed: opts.installed,
      retry: again,
    });
  }
}
