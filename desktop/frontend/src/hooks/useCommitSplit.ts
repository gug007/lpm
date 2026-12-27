import { useMemo, useState } from "react";
import { GenerateCommitSplit, GitMergeState } from "../../bridge/commands";
import { commitChecked, type HookFailure } from "../commitHook";
import { leavesSome, lostTicksText, rereadPicks, toPickedParts, type CarryBy, type FilePick } from "../commitParts";
import { commitGroups, moveFile, type CommitGroup } from "../commitSplit";
import { count } from "../count";
import { DEFAULT_PUSH_CONFIG, pushFlags } from "../gitOptions";
import { pushCommitted } from "../gitPushErrors";
import { toast } from "../notifications/toast";
import { getSettings } from "../store/settings";
import { aiLimitStop, type AIRetry } from "../aiLimit";
import { aiLimitAutoRetry, toastAIError } from "../aiLimitToast";
import { isCanceledError, type AIGeneration } from "./useAIGeneration";
import { aiRunPick, type AIPicker } from "./useAIPicker";
import { useCommitHookFailure, type CommitHookStop } from "./useCommitHookFailure";

export interface CommitSplit {
  /** The commits still to make, in order. */
  groups: CommitGroup[] | null;
  /** How many were made before them, which their numbers go on from. */
  landed: number;
  busy: false | "commit" | "push";
  /** The files whose changes were picked one by one. */
  picks: ReadonlyMap<string, FilePick>;
  /** The hook that stopped the first of `groups`. */
  hook: CommitHookStop;
  setGroups: (groups: CommitGroup[] | null) => void;
  /** Moves a file to the commit at `to` of `groups`, or into a new last one. */
  move: (file: string, to: number) => void;
  /** Asks the AI for a split of `files`, and of the changes picked in others.
   *  One group comes back as a message for the plain commit instead. `retry` is
   *  a run after a limit. */
  plan: (
    files: string[],
    task: string,
    onSingle: (message: string) => void,
    picks?: FilePick[],
    retry?: AIRetry,
  ) => Promise<void>;
  /** Commits every group in order. True once all of them landed. `skipHooks`
   *  is for the first one alone. */
  commitAll: (andPush: boolean, skipHooks?: boolean) => Promise<boolean>;
}

export function useCommitSplit(
  projectName: string,
  projectPath: string,
  gen: AIGeneration,
  ai: AIPicker,
): CommitSplit {
  const [groups, showGroups] = useState<CommitGroup[] | null>(null);
  const [landed, setLanded] = useState(0);
  const [busy, setBusy] = useState<false | "commit" | "push">(false);
  const [picks, setPicks] = useState<FilePick[]>([]);
  const partial = useMemo(() => new Set(picks.filter(leavesSome).map((p) => p.path)), [picks]);
  const picksByPath = useMemo(() => new Map(picks.map((p) => [p.path, p])), [picks]);
  const hook = useCommitHookFailure(groups !== null, projectName);

  const setGroups: CommitSplit["setGroups"] = (next) => {
    showGroups(next);
    if (!next) setLanded(0);
  };

  const move: CommitSplit["move"] = (file, to) => {
    if (!groups) return;
    const [first] = groups;
    if (to !== 0 && first.files.length === 1 && first.files[0] === file) hook.clear();
    showGroups(moveFile(groups, file, to));
  };

  const plan: CommitSplit["plan"] = async (files, task, onSingle, picked = [], retry) => {
    const merge = await GitMergeState(projectPath).catch(() => null);
    if (merge?.merging) {
      toast.error("Finish the merge first. A merge commit can't be split.");
      return;
    }
    const pick = aiRunPick(ai, retry);
    if (pick.account) gen.onAccount(pick.account);
    const parts = picked.map(toPickedParts);
    try {
      const planned = ((await gen.run((genId) =>
        GenerateCommitSplit(projectName, projectPath, pick.cli, pick.model, pick.effort, pick.fast, files, task, genId, parts),
      )) ?? []) as CommitGroup[];
      if (planned.length === 1) {
        onSingle(planned[0].message);
        toast("These changes read as one commit, so the message is filled in.");
      } else if (planned.length > 1) {
        setPicks(picked);
        setLanded(0);
        showGroups(planned);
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

  /** Reads the picked files again. One with a tick that has nowhere to go keeps
   *  its old reading, which git's side refuses: never the whole file instead. */
  const reread = async (before: FilePick[], by: CarryBy) => {
    const { picks: read, lost } = await rereadPicks(projectPath, before, by);
    const now = before.map((pick) => (!lost.includes(pick.path) && read.find((r) => r.path === pick.path)) || pick);
    setPicks(now);
    if (lost.length > 0) toast.error(lostTicksText(lost));
    return { now, lost };
  };

  const commitOne = (message: string, paths: string[], own: FilePick[], skipHooks: boolean) => {
    const parts = own.filter((pick) => paths.includes(pick.path));
    const files = paths.filter((path) => !parts.some((pick) => pick.path === path));
    return commitChecked({ cwd: projectPath, message, files, parts: parts.map(toPickedParts), skipHooks });
  };

  const stop = async (failure: HookFailure, group: CommitGroup, own: FilePick[], andPush: boolean) => {
    const rewrote = own.some((pick) => failure.changed.includes(pick.path));
    const lost = rewrote ? (await reread(own, "place")).lost : [];
    hook.setStopped({
      failure: { ...failure, changed: failure.changed.filter((path) => !lost.includes(path)) },
      message: group.message.trim(),
      files: group.files,
      partial,
      amend: false,
      andPush,
    });
  };

  const commitAll: CommitSplit["commitAll"] = async (andPush, skipHooks = false) => {
    if (!groups || busy) return false;
    setBusy("commit");
    hook.clear();
    try {
      // The first commits, or whoever fixed what a hook found, may have changed them.
      const { now: own, lost } = picks.length > 0 ? await reread(picks, "text") : { now: picks, lost: [] };
      if (lost.length > 0) return false;
      const total = landed + groups.length;
      const { done, error, failure } = await commitGroups(groups, (message, files, i) =>
        commitOne(message, files, own, skipHooks && i === 0),
      );
      if (done < groups.length) {
        const made = landed + done;
        setLanded(made);
        showGroups(groups.slice(done));
        if (failure) await stop(failure, groups[done], own, andPush);
        else
          toast.error(
            made > 0
              ? `Committed ${made} of ${total}. The next commit failed: ${error}`
              : `Commit failed: ${error}`,
          );
        return false;
      }
      const committed = `Committed ${count(total, "commit", "commits")}`;
      if (!andPush) {
        toast.success(committed);
        return true;
      }
      setBusy("push");
      const flags = pushFlags(getSettings().gitPush ?? DEFAULT_PUSH_CONFIG);
      await pushCommitted({ projectPath, committed, flags });
      return true;
    } finally {
      setBusy(false);
    }
  };

  return { groups, landed, busy, picks: picksByPath, hook, setGroups, move, plan, commitAll };
}
