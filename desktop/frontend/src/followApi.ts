import * as commands from "../bridge/commands";
import { MACHINE } from "./machineWords";

// A local project kept in step with another Mac. `paused` means syncing stopped
// and needs an answer; `lastError` is a fault expected to clear on its own.
export interface FollowState {
  project: string;
  slug: string;
  sourceRoot: string;
  // Reads as written, including whether the user asked for the pause themselves.
  paused?: string;
  lastError?: string;
  lastBranch?: string;
  lastSyncedAt: number;
  files: number;
  syncing: boolean;
}

// The first sync is the one that carries the whole project, and it is recorded as
// a follow before it starts — so a copy with no last sync yet is only part of one,
// whether it is arriving, waiting for its machine, or stopped on something.
export function isUnfinished(follow: FollowState): boolean {
  return !follow.lastSyncedAt;
}

// Arriving, or about to go on by itself: `lastError` is what it waits for.
export function isFirstSync(follow: FollowState): boolean {
  return isUnfinished(follow) && !follow.paused;
}

export interface FollowPaused {
  project: string;
  reason: string;
}

// Local contents a sync replaced, saved under an id that is the time it did. The
// first few of the files, out of how many.
export interface SavedEdits {
  id: string;
  files: string[];
  count: number;
}

// A sync replaced local contents. Not a question — a mirror always takes the other
// Mac's version — but the user has to be told, and can have theirs back.
export interface FollowReplaced {
  project: string;
  slug: string;
  replaced: SavedEdits;
}

export type PutBackAnswer = { paused: boolean } & (
  | {
      status: "done";
      // What was here instead, saved in turn.
      swapped?: SavedEdits;
      // The branch they were on has moved on, so they are on none.
      offBranch?: string;
    }
  // Something was done here since, and nothing was touched. Files Git ignores
  // can't be saved, so those only the user can move.
  | { status: "inTheWay"; files: string[]; count: number; commits: boolean; ignored: boolean }
  | { status: "gone" }
);

// Same presence check as the one-shot transfer: an app shell built before these
// commands existed still loads this UI, and gets a hidden control rather than a
// crash.
const bridge = commands as unknown as Partial<{
  FollowList(): Promise<FollowState[]>;
  FollowStop(project: string): Promise<void>;
  FollowPause(project: string): Promise<void>;
  FollowResume(project: string): Promise<void>;
  FollowPutBack(project: string, id: string, swap: boolean): Promise<PutBackAnswer>;
}>;

const UNSUPPORTED = `Following a ${MACHINE.noun} isn't available in this version of lpm`;

export function followSupported(): boolean {
  return typeof bridge.FollowStop === "function";
}

export async function followList(): Promise<FollowState[]> {
  if (!bridge.FollowList) return [];
  return (await bridge.FollowList()) ?? [];
}

export async function followPause(project: string): Promise<void> {
  if (!bridge.FollowPause) throw new Error(UNSUPPORTED);
  await bridge.FollowPause(project);
}

export async function followStop(project: string): Promise<void> {
  if (!bridge.FollowStop) throw new Error(UNSUPPORTED);
  await bridge.FollowStop(project);
}

export async function followResume(project: string): Promise<void> {
  if (!bridge.FollowResume) throw new Error(UNSUPPORTED);
  await bridge.FollowResume(project);
}

/// Pauses the sync and has the saved edits back in the folder. `swap` saves what
/// was done there since the same way first; without it, that stops it.
export async function followPutBack(project: string, id: string, swap: boolean): Promise<PutBackAnswer> {
  if (!bridge.FollowPutBack) throw new Error(UNSUPPORTED);
  return bridge.FollowPutBack(project, id, swap);
}
