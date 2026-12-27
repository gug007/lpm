import type { ArchivedProject } from "../../projectArchive";
import { relativeAgo } from "../../relativeTime";
import type { PaletteItem } from "../types";
import { whereDetail, type Machines } from "./where";

export interface ArchivedActs {
  open: (name: string) => void;
  unarchive: (name: string, label: string) => void;
}

function archivedWhen(at: number, now: number): string {
  if (at <= 0) return "Archived";
  if (new Date(at).toDateString() === new Date(now).toDateString()) return "Archived today";
  return `Archived ${relativeAgo(Math.floor(at / 1000))}`;
}

// The projects on the Archive page, for someone typing the name of one the
// sidebar no longer has. Return opens it as that page's Open does, which leaves
// it archived; ⌘Return brings it back.
export function archivedItems(
  byMachine: Readonly<Record<string, ArchivedProject[]>>,
  now: number,
  acts: ArchivedActs,
  machines: Machines = {},
): PaletteItem[] {
  return Object.values(byMachine)
    .flat()
    .map((p) => ({
      id: `archived:${p.name}`,
      kind: "project",
      title: p.label,
      detail: whereDetail(archivedWhen(p.archivedAt, now), p.name, machines),
      keywords: `${p.name} ${p.root}`,
      icon: "archive",
      aside: true,
      open: { label: "Open", run: () => acts.open(p.name) },
      alt: { label: "Unarchive", run: () => acts.unarchive(p.name, p.label) },
      altOnRow: true,
    }));
}
