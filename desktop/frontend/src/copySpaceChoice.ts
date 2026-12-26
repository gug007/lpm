import { count } from "./count";
import { freeableBytes, type CopySpaceInfo } from "./diskSpace";
import { agentBusy } from "./sidebarAgents";
import { formatDisk } from "./formatDisk";
import type { ProjectInfo } from "./types";

export type CopySpaces = ReadonlyMap<string, CopySpaceInfo | null>;

export type CopyUse = "running" | "agent" | "inUse" | "kept";

/** Why a copy is left alone, if it is. */
export function copyInUse(copy: ProjectInfo, space?: CopySpaceInfo | null): CopyUse | null {
  if (copy.running || space?.running) return "running";
  if (agentBusy(copy)) return "agent";
  if (space?.inUse) return "inUse";
  return space?.kept ? "kept" : null;
}

export interface CopySpaceChoice {
  // The ticked copies that have something to free, once each has been measured.
  chosen: ProjectInfo[];
  bytes: number;
  // Every copy still being measured, while the answer waits for one of them.
  measuring: number;
  label: string;
}

export function copySpaceChoice(
  copies: ProjectInfo[],
  spaces: CopySpaces,
  ticked: ReadonlySet<string>,
): CopySpaceChoice {
  const idle = copies.filter((p) => copyInUse(p, spaces.get(p.name)) === null);
  const freeable = idle.filter((p) => freeableBytes(spaces.get(p.name)) > 0);
  const chosen = freeable.filter((p) => ticked.has(p.name));
  const waits =
    chosen.length === 0
      ? copies.some((p) => !spaces.has(p.name))
      : idle.some((p) => ticked.has(p.name) && !spaces.has(p.name));
  const measuring = waits ? copies.filter((p) => !spaces.has(p.name)).length : 0;
  const bytes = chosen.reduce((n, p) => n + freeableBytes(spaces.get(p.name)), 0);
  const label =
    measuring > 0
      ? `Measuring ${count(measuring, "copy", "copies")}…`
      : chosen.length > 0
        ? `Free ${formatDisk(bytes)} in ${count(chosen.length, "copy", "copies")}`
        : freeable.length > 0
          ? "Tick copies to free"
          : "Nothing to free";
  return { chosen, bytes, measuring, label };
}
