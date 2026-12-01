import { useEffect } from "react";
import { create } from "zustand";
import { SkillUpdates as ReadSkillUpdates, UpdateSkills } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { SkillUpdateResult, SkillUpdates } from "../lpmCommands";
import { toast } from "../notifications/toast";
import { peerSlugOf, prefixName } from "../peer/markers";

// Where each global skill not made in lpm came from, and whether its source has a
// newer version. Global skills belong to a computer, so this is kept per computer:
// a project on a paired one reads that one's. The computer asks the sources at most
// once an hour, so reading again when its global list changes costs no network.

interface SkillUpdatesState {
  byMachine: Record<string, SkillUpdates>;
  // The skills whose update is running, per computer.
  updating: Record<string, readonly string[]>;
  load: (project: string, force?: boolean) => Promise<void>;
  update: (project: string, names: string[]) => Promise<void>;
}

const NONE: readonly string[] = [];

function machineOf(project: string): string {
  return peerSlugOf(project) ?? "";
}

// What the change event says for a computer's global list: "" for this one's, the
// paired one's prefix for its.
function globalChangeOf(machine: string): string {
  return machine ? prefixName(machine, "") : "";
}

function same(a: SkillUpdates | undefined, b: SkillUpdates): boolean {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b);
}

function told({ updated, failed }: SkillUpdateResult) {
  if (failed.length === 1) toast.error(failed[0].error);
  else if (failed.length > 1) toast.error(`${failed.length} skills weren't updated. ${failed[0].error}`);
  if (updated.length === 1) toast.success(`Updated /${updated[0]}.`);
  else if (updated.length > 1) toast.success(`Updated ${updated.length} skills.`);
}

export const useSkillUpdatesStore = create<SkillUpdatesState>((set) => ({
  byMachine: {},
  updating: {},
  load: async (project, force = false) => {
    const machine = machineOf(project);
    try {
      const updates = (await ReadSkillUpdates(project, force)) as SkillUpdates;
      set((s) => (same(s.byMachine[machine], updates) ? s : { byMachine: { ...s.byMachine, [machine]: updates } }));
    } catch {
      // A computer on an older lpm has no sources to tell.
    }
  },
  update: async (project, names) => {
    const machine = machineOf(project);
    const running = (s: SkillUpdatesState) => s.updating[machine] ?? NONE;
    set((s) => ({ updating: { ...s.updating, [machine]: [...running(s), ...names] } }));
    try {
      const result = (await UpdateSkills(project, names)) as SkillUpdateResult;
      set((s) => ({ byMachine: { ...s.byMachine, [machine]: result.updates } }));
      told(result);
    } catch (err) {
      toast.error(String(err));
    } finally {
      set((s) => ({ updating: { ...s.updating, [machine]: running(s).filter((n) => !names.includes(n)) } }));
    }
  },
}));

// Read when the Skills tab comes into view and whenever the project's computer's
// global list changes while it is, with the skills whose update is running there.
export function useSkillUpdatesFor(
  project: string,
  visible: boolean,
): { updates: SkillUpdates | null; updating: readonly string[] } {
  const machine = machineOf(project);
  const updates = useSkillUpdatesStore((s) => s.byMachine[machine] ?? null);
  const updating = useSkillUpdatesStore((s) => s.updating[machine] ?? NONE);
  useEffect(() => {
    if (!visible) return;
    const { load } = useSkillUpdatesStore.getState();
    const globalChange = globalChangeOf(machineOf(project));
    void load(project);
    const off = EventsOn("lpm-commands-changed", (changed: unknown) => {
      if (changed === globalChange) void load(project);
    });
    return () => {
      if (typeof off === "function") off();
    };
  }, [project, visible]);
  return { updates, updating };
}
