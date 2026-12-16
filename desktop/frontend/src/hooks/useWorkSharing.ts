import { useCallback, useEffect, useRef, useState } from "react";
import { SetWorkSharing, WorkSharing } from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import { MACHINE } from "../machineWords";
import { toast } from "../notifications/toast";
import { peerSlugOf } from "../peer/markers";
import { useAppStore } from "../store/app";
import { HERE, WORK_SHARING_CHANGED, type SharingComputer } from "../workSharing";
import { usePeerAlias } from "./usePeerAlias";

// A copy shares the choice of the project it was made from.
function sharesWith(projectName: string, changed: string): boolean {
  if (changed === projectName) return true;
  return useAppStore.getState().projects.find((p) => p.name === projectName)?.parentName === changed;
}

// The computers that can take a project's heavy work, and which of them do. A
// connected computer's project has that computer's own list. Read while the
// project is on screen, and again on coming back.
export function useWorkSharing(projectName: string, active: boolean) {
  const slug = peerSlugOf(projectName);
  const alias = usePeerAlias(slug);
  const reachable = !slug || alias !== null;
  const [computers, setComputers] = useState<SharingComputer[]>([]);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    if (document.hidden) return;
    const turn = ++latest.current;
    // An lpm there from before this has no answer, and so no list.
    const rows = await WorkSharing(projectName).catch(() => []);
    if (turn === latest.current) setComputers(rows);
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

  const setOn = async (id: string, on: boolean) => {
    latest.current++;
    setComputers((rows) => rows.map((c) => (c.id === id ? { ...c, on } : c)));
    try {
      await SetWorkSharing(projectName, id, on);
    } catch (err) {
      toast.error(`Couldn't change which computers share the work: ${err}`);
      void refresh();
    }
  };

  const here = slug ? (alias ?? MACHINE.AnotherMachine) : MACHINE.ThisMachine;
  return { computers: computers.map((c) => (c.id === HERE ? { ...c, name: here } : c)), setOn };
}
