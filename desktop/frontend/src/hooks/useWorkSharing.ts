import { useCallback, useEffect, useRef, useState } from "react";
import { SetWorkSharing, SetWorkSparing, StopWork, WorkSharing, WorkSharingUse } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "../store/app";
import { HERE, NO_WORK, WORK_SHARING_CHANGED, type SharedWork } from "../workSharing";
import { usePeerAlias } from "./usePeerAlias";

// A copy shares the choice of the project it was made from.
function sharesWith(projectName: string, changed: string): boolean {
  if (changed === projectName) return true;
  return useAppStore.getState().projects.find((p) => p.name === projectName)?.parentName === changed;
}

// The computers that can take a project's heavy work, which of them do, and what
// runs and waits. A connected computer's project has that computer's own list.
// Read while the project is on screen, and again on coming back.
export function useWorkSharing(projectName: string, active: boolean) {
  const slug = peerSlugOf(projectName);
  const alias = usePeerAlias(slug);
  const reachable = !slug || alias !== null;
  const [work, setWork] = useState<SharedWork>(NO_WORK);
  const [readAt, setReadAt] = useState(0);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (document.hidden) return;
    const turn = ++latest.current;
    // An lpm there from before this has no answer, and so no list.
    const now = await WorkSharing(projectName).catch(() => NO_WORK);
    if (turn !== latest.current) return;
    setWork(now);
    setReadAt(Date.now());
  }, [projectName]);

  useEffect(() => {
    if (!active || !reachable) return;
    void refresh();
    const off = EventsOn(WORK_SHARING_CHANGED, (changed: string | null) => {
      if (!changed || sharesWith(projectName, changed)) void refresh();
    });
    document.addEventListener("visibilitychange", refresh);
    return () => {
      off();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [active, reachable, projectName, refresh]);

  // Shown at once, and read again when it didn't work.
  const change = async (shown: (work: SharedWork) => SharedWork, kept: Promise<void>, failed: string) => {
    latest.current++;
    setWork(shown);
    try {
      await kept;
    } catch (err) {
      toast.error(`${failed}: ${err}`);
      void refresh();
    }
  };

  const here = slug ? (alias ?? MACHINE.AnotherMachine) : MACHINE.ThisMachine;
  const computers = work.computers.map((c) => (c.id === HERE ? { ...c, name: here } : c));
  return {
    work: { ...work, computers },
    readAt,
    refresh,
    setOn: (id: string, on: boolean) =>
      change(
        (now) => ({ ...now, computers: now.computers.map((c) => (c.id === id ? { ...c, on } : c)) }),
        SetWorkSharing(projectName, id, on),
        "Couldn't change which computers share the work",
      ),
    setSparing: (on: boolean) =>
      change(
        (now) => ({ ...now, sparing: now.sparing && { ...now.sparing, on } }),
        SetWorkSparing(projectName, on),
        "Couldn't change that",
      ),
    use: async (id: string) => {
      const name = computers.find((c) => c.id === id)?.name;
      await WorkSharingUse(projectName, id).catch((err) => toast.error(`Couldn't use ${name}: ${err}`));
      await refresh();
    },
    stop: (ids: number[]) =>
      StopWork(projectName, ids).catch((err) => {
        toast.error(`Couldn't stop that: ${err}`);
      }),
  };
}

export type WorkSharingControls = ReturnType<typeof useWorkSharing>;
