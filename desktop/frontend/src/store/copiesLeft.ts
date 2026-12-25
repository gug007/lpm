import { DuplicateStatus, ListProjects, PeerState } from "../../bridge/commands";
import { isSetupFailure, scriptFailure } from "../copyScripts";
import type { ToastAction, ToastOptions } from "../notifications/types";
import { peerSlugOf } from "../peer/markers";
import type { PeerClient } from "../peer/usePeerState";
import type { ProjectInfo, SpawnTask } from "../types";
import { ignoresStart } from "../worktreeStart";

// What a request for copies says of each one, index-aligned.
export interface PerCopy {
  labels?: string[];
  abouts?: string[];
  folderIds?: string[];
  tasksPerCopy?: SpawnTask[][];
  targetsPerCopy?: string[];
}

const PER_COPY = ["labels", "abouts", "folderIds", "tasksPerCopy", "targetsPerCopy"] as const;

// The same request from its copy `first` on.
export function requestFrom<T extends PerCopy>(request: T, first: number): T {
  const rest: PerCopy = {};
  for (const key of PER_COPY) {
    if (request[key]) Object.assign(rest, { [key]: request[key].slice(first) });
  }
  return { ...request, ...rest };
}

// Time to notice that "Cancel rest" was a mistake.
export const CANCELED_TOAST_MS = 10_000;

export const makeOthersLabel = (left: number) => (left === 1 ? "Make the other one" : `Make the other ${left}`);

// The name a copy has once it's made: its folder's.
export function nameOnceMade(projects: ProjectInfo[], source: string, folderId: string | undefined): string | undefined {
  const original = projects.find((p) => p.name === source)?.parentName || source;
  return folderId && `${original}-${folderId}`;
}

export async function copyIsThere(name: string | undefined): Promise<boolean> {
  if (!name) return false;
  const listed: unknown = await Promise.resolve(ListProjects()).catch(() => null);
  return Array.isArray(listed) && listed.some((p) => p.name === name);
}

// The copies paired computers were asked for and that didn't come back as made, by
// folder id. One that lost its connection goes on making its copy all the same.
const asked = new Map<string, string>();

export function rememberAsked(folderId: string | undefined, name: string): void {
  if (folderId) asked.set(folderId, name);
}

export function forgetAsked(folderId: string | undefined): void {
  if (folderId) asked.delete(folderId);
}

// The copy the computer `slug` was already asked for, made by now or still being
// made. `null` when there's none to wait for, so it has to be asked.
export async function askedEarlier(
  slug: string,
  folderId: string | undefined,
): Promise<{ name: string; made: boolean } | null> {
  const name = folderId && asked.get(folderId);
  if (!name || peerSlugOf(name) !== slug) return null;
  const status = (await DuplicateStatus(name)) as string | { done?: { ok?: boolean; error?: string } } | null;
  if (status === "running") return { name, made: false };
  const done = typeof status === "object" ? status?.done : undefined;
  if (done?.ok) return { name, made: true };
  if (!(await copyIsThere(name))) return null;
  if (done) throw new Error(done.error || "Duplicate failed");
  return { name, made: true };
}

// An older lpm would make the worktree all the same, from the commit it's on.
export async function ensureTakesStart(source: string): Promise<void> {
  const { peers } = (await PeerState()) as { peers: PeerClient[] };
  const outdated = ignoresStart([source], peers);
  if (outdated) throw new Error(`Update lpm on ${outdated} to start a worktree from another branch.`);
}

interface Stopped {
  // Why it stopped, as the backend put it and as it's told.
  message: string;
  reason: string;
  // The copy it stopped at was made all the same; what failed came after.
  there: boolean;
  // How many were made, that one included, and what to say when some or none were.
  made: number;
  count: number;
  someText: string;
  noneText: string;
  noun: string;
  action?: ToastAction;
}

// The toast for copies that stopped on an error.
export function stoppedToast(s: Stopped): [title: string, options: ToastOptions] {
  if (s.there && (s.made === 1 || s.made === s.count)) {
    const { title, details } = scriptFailure(s.message);
    const description = `The ${s.noun} is there, but nothing was started in it.`;
    return [title.replace(/:$/, ""), { description, details, action: s.action }];
  }
  if (s.made === 0) return [`${s.noneText}: ${s.reason}`, { action: s.action }];
  const setup = isSetupFailure(s.message) ? scriptFailure(s.message) : null;
  return [s.someText, { description: setup?.title ?? (s.reason || undefined), details: setup?.details, action: s.action }];
}
