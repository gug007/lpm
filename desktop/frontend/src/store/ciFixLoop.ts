import { create } from "zustand";
import type { CiFixLoop } from "../types";

// Keep fixing until green, by project, as this computer or a connected one
// last said: a running loop, or how the last one ended.
interface CiFixLoopState {
  loops: Record<string, CiFixLoop>;
  /** The last end the user took off the board, by project (`fixLoopKey`). */
  dismissed: Record<string, string>;
  /** The last end that left checks running, by project (`fixLoopKey`). */
  unfinished: Record<string, string>;
  apply: (loop: CiFixLoop) => void;
  forget: (project: string) => void;
  dismiss: (loop: CiFixLoop) => void;
  leaveUnfinished: (loop: CiFixLoop) => void;
}

export const useCiFixLoops = create<CiFixLoopState>((set) => ({
  loops: {},
  dismissed: {},
  unfinished: {},
  apply: (loop) => set((s) => ({ loops: { ...s.loops, [loop.project]: loop } })),
  forget: (project) =>
    set((s) => {
      if (!s.loops[project]) return s;
      const loops = { ...s.loops };
      delete loops[project];
      return { loops };
    }),
  dismiss: (loop) => set((s) => ({ dismissed: { ...s.dismissed, [loop.project]: fixLoopKey(loop) } })),
  leaveUnfinished: (loop) => set((s) => ({ unfinished: { ...s.unfinished, [loop.project]: fixLoopKey(loop) } })),
}));

/** One end of a loop, told apart from the project's next. */
export const fixLoopKey = (loop: CiFixLoop) => [loop.branch, loop.sha, loop.round, loop.detail].join("|");

export function fixLoopRunning(loop: CiFixLoop | undefined): boolean {
  return loop?.state === "starting" || loop?.state === "fixing" || loop?.state === "watching";
}
