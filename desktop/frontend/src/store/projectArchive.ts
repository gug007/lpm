import { create } from "zustand";
import {
  ArchiveProject,
  ListProjectTerminals,
  StopTerminal,
  UnarchiveProject,
} from "../../bridge/commands";
import { toast } from "../notifications/toast";
import { openMainView } from "../openMainView";
import { isPeerName } from "../peer/markers";
import type { ConnectedPeer } from "../peer/route";
import {
  archiveLocation,
  archivePreview,
  listArchived,
  type ArchivedProject,
  type ArchivePreviewInfo,
} from "../projectArchive";
import { DEFAULT_SIDEBAR_NAV } from "../sidebarNav";
import { useAppStore } from "./app";
import { useSettingsStore } from "./settings";

export interface ArchiveTarget {
  name: string;
  label: string;
}

// A project the archive confirmation is about, with what archiving it does.
export interface ArchiveAsk extends ArchiveTarget {
  preview: ArchivePreviewInfo;
  terminals: number;
}

interface ProjectArchiveState {
  // Each machine's archived projects: "" for this one, else a paired slug.
  byMachine: Record<string, ArchivedProject[]>;
  peers: ConnectedPeer[];
  // Empty while nothing is asked.
  asking: ArchiveAsk[];
  onConfirmed: (() => void) | undefined;
  load: () => Promise<void>;
  ask: (targets: ArchiveTarget[], onConfirmed?: () => void) => Promise<void>;
  dismiss: () => void;
  confirm: () => Promise<void>;
  unarchive: (targets: ArchiveTarget[]) => Promise<void>;
}

export function archiveWhere(): string {
  return archiveLocation(useSettingsStore.getState().sidebarNavInSidebar ?? DEFAULT_SIDEBAR_NAV);
}

async function terminalIds(names: string[]): Promise<string[]> {
  const lists = await Promise.all(names.map((n) => ListProjectTerminals(n).catch(() => [])));
  return lists
    .flatMap((list: unknown) => (Array.isArray(list) ? list : []))
    .map((t) => (t as { id?: unknown } | null)?.id)
    .filter((id): id is string => typeof id === "string" && id.length > 0);
}

// The project and its copies, as this window lists them.
function family(name: string): string[] {
  const copies = useAppStore.getState().projects.filter((p) => p.parentName === name);
  return [name, ...copies.map((p) => p.name)];
}

async function archiveOne(name: string): Promise<void> {
  const app = useAppStore.getState();
  if (app.detached.has(name)) await app.attachProject(name);
  // This window closes a local project's terminals as it drops the project,
  // keeping their tabs for when it comes back. A paired machine's terminals
  // run on there whatever this window shows, so they're closed by hand.
  if (isPeerName(name)) {
    const ids = await terminalIds(family(name));
    await Promise.all(ids.map((id) => StopTerminal(id).catch(() => {})));
  }
  await ArchiveProject(name);
}

const several = (targets: ArchiveTarget[]) =>
  targets.length === 1 ? targets[0].label : `${targets.length} projects`;

let loadSeq = 0;

export const useProjectArchiveStore = create<ProjectArchiveState>((set, get) => ({
  byMachine: {},
  peers: [],
  asking: [],
  onConfirmed: undefined,

  load: async () => {
    const seq = ++loadSeq;
    const machines = ["", ...get().peers.map((p) => p.slug)];
    // A paired machine whose lpm predates archiving can't list any: it keeps
    // what it had, which is nothing.
    const lists = await Promise.all(machines.map((m) => listArchived(m).catch(() => null)));
    if (seq !== loadSeq) return;
    set((s) => {
      const next: Record<string, ArchivedProject[]> = {};
      machines.forEach((m, i) => {
        const list = lists[i] ?? s.byMachine[m];
        if (list) next[m] = list;
      });
      return { byMachine: next };
    });
  },

  ask: async (targets, onConfirmed) => {
    try {
      const asking = await Promise.all(
        targets.map(async ({ name, label }): Promise<ArchiveAsk> => {
          const [preview, terminals] = await Promise.all([archivePreview(name), terminalIds(family(name))]);
          return { name, label, preview, terminals: terminals.length };
        }),
      );
      set({ asking, onConfirmed });
    } catch (err) {
      toast.error(`Couldn't archive ${several(targets)}`, { description: String(err) });
    }
  },

  dismiss: () => set({ asking: [], onConfirmed: undefined }),

  confirm: async () => {
    const { asking, onConfirmed } = get();
    if (asking.length === 0) return;
    set({ asking: [], onConfirmed: undefined });
    onConfirmed?.();
    const archived: ArchiveTarget[] = [];
    const failed: { target: ArchiveTarget; error: string }[] = [];
    for (const { name, label } of asking) {
      try {
        await archiveOne(name);
        archived.push({ name, label });
      } catch (err) {
        failed.push({ target: { name, label }, error: String(err) });
      }
    }
    if (archived.length > 0) {
      await Promise.all([useAppStore.getState().refreshProjects(), get().load()]);
      toast.success(`${several(archived)} archived`, {
        description: `Unarchive ${archived.length === 1 ? "it" : "them"} anytime from ${archiveWhere()}.`,
        action: { label: "Undo", onClick: () => void get().unarchive(archived) },
      });
    }
    if (failed.length > 0) {
      toast.error(`Couldn't archive ${several(failed.map((f) => f.target))}`, {
        description:
          failed.length === 1 ? failed[0].error : failed.map(({ target, error }) => `${target.label}: ${error}`).join("\n"),
      });
    }
  },

  unarchive: async (targets) => {
    const failed: string[] = [];
    for (const t of targets) {
      try {
        await UnarchiveProject(t.name);
      } catch (err) {
        failed.push(`${t.label}: ${err}`);
      }
    }
    await Promise.all([useAppStore.getState().refreshProjects(), get().load()]);
    if (failed.length > 0) {
      toast.error(`Couldn't unarchive ${failed.length === 1 ? "a project" : `${failed.length} projects`}`, {
        description: failed.join("\n"),
      });
      return;
    }
    const [only] = targets;
    if (targets.length === 1 && only) {
      toast.success(`${only.label} is back in the sidebar`, {
        action: { label: "Open", onClick: () => useAppStore.getState().selectProject(only.name) },
      });
    } else if (targets.length > 1) {
      toast.success(`${targets.length} projects are back in the sidebar`);
    }
  },
}));

export function useArchivedCount(): number {
  return useProjectArchiveStore((s) =>
    Object.values(s.byMachine).reduce((n, list) => n + list.length, 0),
  );
}

// A detached window has no main area of its own, so the main window shows it.
export function openArchiveView(): void {
  openMainView("archive");
}

export function askArchiveProjects(targets: ArchiveTarget[], onConfirmed?: () => void): void {
  if (targets.length > 0) void useProjectArchiveStore.getState().ask(targets, onConfirmed);
}
