import { useMemo, useState } from "react";
import { GenerateCommitSplit, GitCommit, GitMergeState, GitPush } from "../../bridge/commands";
import { commitChecked, hookHeadline } from "../commitHook";
import type { PickedParts } from "../commitParts";
import { commitGroups, type CommitGroup } from "../commitSplit";
import { count } from "../count";
import { DEFAULT_PUSH_CONFIG, pushFlags } from "../gitOptions";
import { pullAndPush, toastPushError } from "../gitPushErrors";
import { toast } from "../notifications/toast";
import { announcePush } from "../pushNextSteps";
import { getSettings } from "../store/settings";
import { aiLimitStop, type AIRetry } from "../aiLimit";
import { aiLimitAutoRetry, toastAIError } from "../aiLimitToast";
import { isCanceledError, type AIGeneration } from "./useAIGeneration";
import { aiRunPick, type AIPicker } from "./useAIPicker";

export interface CommitSplit {
  groups: CommitGroup[] | null;
  busy: false | "commit" | "push";
  /** The files that go in with only some of their changes. */
  partial: ReadonlySet<string>;
  setGroups: (groups: CommitGroup[] | null) => void;
  /** Asks the AI for a split of `files`, and of the changes picked in others.
   *  One group comes back as a message for the plain commit instead. `retry` is
   *  a run after a limit. */
  plan: (
    files: string[],
    task: string,
    onSingle: (message: string) => void,
    parts?: PickedParts[],
    retry?: AIRetry,
  ) => Promise<void>;
  /** Commits every group in order. True once all of them landed. */
  commitAll: (andPush: boolean) => Promise<boolean>;
}

export function useCommitSplit(
  projectName: string,
  projectPath: string,
  gen: AIGeneration,
  ai: AIPicker,
): CommitSplit {
  const [groups, setGroups] = useState<CommitGroup[] | null>(null);
  const [busy, setBusy] = useState<false | "commit" | "push">(false);

  const [parts, setParts] = useState<PickedParts[]>([]);
  const partial = useMemo(() => new Set(parts.map((p) => p.path)), [parts]);

  const plan: CommitSplit["plan"] = async (files, task, onSingle, picked = [], retry) => {
    const merge = await GitMergeState(projectPath).catch(() => null);
    if (merge?.merging) {
      toast.error("Finish the merge first. A merge commit can't be split.");
      return;
    }
    const pick = aiRunPick(ai, retry);
    if (pick.account) gen.onAccount(pick.account);
    try {
      const planned = ((await gen.run((genId) =>
        GenerateCommitSplit(projectName, projectPath, pick.cli, pick.model, pick.effort, pick.fast, files, task, genId, picked),
      )) ?? []) as CommitGroup[];
      if (planned.length === 1) {
        onSingle(planned[0].message);
        toast("These changes read as one commit, so the message is filled in.");
      } else if (planned.length > 1) {
        setParts(picked);
        setGroups(planned);
      }
    } catch (err) {
      if (isCanceledError(err)) return;
      const again = (r: AIRetry) => void plan(files, task, onSingle, picked, r);
      const stop = aiLimitStop(err);
      const auto = stop && !retry ? aiLimitAutoRetry(stop, ai.aiCLIs) : null;
      if (auto) again(auto);
      else toastAIError(err, `Couldn't split the changes: ${String(err)}`, { installed: ai.aiCLIs, retry: again });
    }
  };

  const commitOne = async (message: string, paths: string[]) => {
    const own = parts.filter((p) => paths.includes(p.path));
    if (own.length === 0) return GitCommit(projectPath, message, paths);
    const files = paths.filter((path) => !partial.has(path));
    const failure = await commitChecked({ cwd: projectPath, message, files, parts: own });
    if (failure) throw [hookHeadline(failure), failure.summary].filter(Boolean).join(": ");
  };

  const commitAll: CommitSplit["commitAll"] = async (andPush) => {
    if (!groups || busy) return false;
    setBusy("commit");
    try {
      const total = groups.length;
      const result = await commitGroups(groups, commitOne);
      if (result.error !== undefined) {
        setGroups(groups.slice(result.done));
        toast.error(
          result.done > 0
            ? `Committed ${result.done} of ${total}. The next commit failed: ${result.error}`
            : `Commit failed: ${result.error}`,
        );
        return false;
      }
      if (!andPush) {
        toast.success(`Committed ${count(total, "commit", "commits")}`);
        return true;
      }
      setBusy("push");
      try {
        await GitPush(projectPath, pushFlags(getSettings().gitPush ?? DEFAULT_PUSH_CONFIG));
        void announcePush(`Committed ${count(total, "commit", "commits")} and pushed`, projectPath);
      } catch (err) {
        toastPushError(err, `Committed ${count(total, "commit", "commits")}, but the push failed: ${String(err)}`, {
          pullAndPush: () => void pullAndPush(projectPath),
        });
      }
      return true;
    } finally {
      setBusy(false);
    }
  };

  return { groups, busy, partial, setGroups, plan, commitAll };
}
