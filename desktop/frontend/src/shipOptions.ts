import type { LaunchpadOption } from "./launchpadAgentActions";
import { readLocalJson, writeLocalJson } from "./localJson";
import type { PrMergeMethod } from "./types";

// What a repository lets a shipped card do past its pull request
// (ship_options.rs): a sentence for each part that can't be offered.
export interface ShipOptions {
  noFix?: string;
  noMerge?: string;
  base: string;
  methods: PrMergeMethod[];
}

/** The two switches of the ship window, as last left. */
export interface ShipPick {
  fix: boolean;
  merge: boolean;
}

const KEY = "lpm:board:ship:v1";

export function loadShipPick(): ShipPick {
  const accept = (saved: unknown) => {
    const pick = saved as Partial<ShipPick> | null;
    return { fix: pick?.fix === true, merge: pick?.merge === true };
  };
  return readLocalJson(KEY, accept, { fix: false, merge: false });
}

export function saveShipPick(pick: ShipPick): void {
  writeLocalJson(KEY, pick);
}

/** What GitHub has said so far. */
export type ShipAnswer =
  | { kind: "loading" }
  | { kind: "failed"; reason: string }
  | { kind: "loaded"; options: ShipOptions };

const NO_AGENT = "No agent in this project can start on a fix by itself.";

/** Why a switch can't be used, or null when it can. */
export function shipBlocks(
  answer: ShipAnswer,
  agent: LaunchpadOption | null,
): { fix: string | null; merge: string | null } {
  if (answer.kind === "failed") return { fix: answer.reason, merge: answer.reason };
  const options = answer.kind === "loaded" ? answer.options : null;
  return {
    fix: options?.noFix ?? (agent ? null : NO_AGENT),
    merge: options?.noMerge ?? null,
  };
}
