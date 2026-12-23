import type { CommandMap } from "../backend";
import { emitEvent } from "../ipc";
import type { ShipOptions } from "../../shipOptions";
import { fixLoopRunning } from "../../store/ciFixLoop";
import { CI_FIX_LOOP_EVENT, type CiFixLoop } from "../../types";
import { openPull, pullRequestCommands } from "./pullRequest";
import { project } from "./state";

const loops = new Map<string, CiFixLoop>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function tell(loop: CiFixLoop): CiFixLoop {
  loops.set(loop.project, loop);
  emitEvent(CI_FIX_LOOP_EVENT, loop);
  return loop;
}

// The sample's checks pass, so an agent armed for a failure has nothing to do.
export const shipCommands: CommandMap = {
  ship_options: ({ projectName }): ShipOptions => {
    const remote = !!project(String(projectName))?.remote;
    const why = remote ? "This doesn't work for SSH projects." : undefined;
    return { noFix: why, noMerge: why, base: "main", methods: ["merge", "squash", "rebase"] };
  },
  arm_ci_fix_loop: ({ projectName, agent }): CiFixLoop => {
    const name = String(projectName);
    const root = project(name)?.root ?? "";
    const pull = openPull(root);
    if (!pull) throw new Error("This branch isn't pushed to GitHub.");
    const sha = "7c41e2a";
    const loop: CiFixLoop = {
      project: name,
      agent: String(agent),
      branch: pull.branch,
      round: 0,
      maxRounds: 3,
      state: "watching",
      sha,
      detail: `Checks are running on ${sha}. ${String(agent)} fixes any that fail`,
      progress: 0,
    };
    clearTimeout(timers.get(name));
    timers.set(
      name,
      setTimeout(() => {
        const watch = pullRequestCommands.pull_request_merge_watch({ cwd: root }) as { number: number } | null;
        const detail = "Nothing to fix: no check failed";
        tell({ ...loop, state: "passed", detail, progress: 1, merges: watch?.number });
      }, pull.msLeft + 500),
    );
    return tell(loop);
  },
  cancel_ci_fix_loop: ({ projectName }) => {
    const name = String(projectName);
    const loop = loops.get(name);
    clearTimeout(timers.get(name));
    if (loop && fixLoopRunning(loop)) tell({ ...loop, state: "cancelled", detail: "Stopped", progress: 1 });
    return null;
  },
  ci_fix_loop_state: ({ projectName }): CiFixLoop | null => loops.get(String(projectName)) ?? null,
};
