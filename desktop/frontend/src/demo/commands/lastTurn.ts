import type { LastTurn } from "../../components/files/useLastTurn";
import type { CommandMap } from "../backend";
import type { SeedChange } from "../seed/types";
import { diff } from "./changeText";
import { projectAt } from "./state";

// The last turn the sample's agent took in a project, between two saved copies
// named "turn-start" and "turn-end".
const START = "turn-start";
const END = "turn-end";

const loadedAt = Date.now();

const turnOf = (cwd: unknown) => projectAt(String(cwd))?.git.lastTurn;

export const isTurn = (head: unknown) => head === END;

export const turnChange = (cwd: unknown, path: string): SeedChange | undefined =>
  turnOf(cwd)?.files.find((f) => f.path === path);

export const turnFileDiffs = (cwd: unknown) =>
  Object.fromEntries((turnOf(cwd)?.files ?? []).map((f) => [f.path, diff(f)]));

export const lastTurnCommands: CommandMap = {
  git_last_turn: ({ cwd }): LastTurn | null => {
    const turn = turnOf(cwd);
    if (!turn) return null;
    return {
      base: START,
      head: END,
      at: loadedAt - turn.agoMs,
      agent: turn.agent,
      running: false,
      files: turn.files.map(({ path, status }) => ({ path, status })),
    };
  },
};
