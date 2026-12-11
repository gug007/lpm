import { useEffect } from "react";
import { toast } from "../notifications/toast";
import { TakeUpdateNote } from "../../bridge/commands";
import { plural } from "../projectArchive";

interface RestartOutcome {
  kept: number;
  stopped: number;
  ended: number;
  actions: number;
}

interface UpdateNote {
  from: string;
  to: string;
  restart?: RestartOutcome;
}

/** "3 agents kept running · 1 agent stopped mid-task"; empty when nothing ran. */
export function restartSummary(restart: RestartOutcome | undefined): string {
  if (!restart) return "";
  return [
    restart.kept > 0 && `${plural(restart.kept, "agent")} kept running`,
    restart.stopped > 0 && `${plural(restart.stopped, "agent")} stopped mid-task`,
    restart.ended > 0 && `${plural(restart.ended, "terminal")} ended`,
    restart.actions > 0 && `${plural(restart.actions, "action")} stopped`,
  ]
    .filter(Boolean)
    .join(" · ");
}

// An update restarts lpm, often with nobody watching: the window it comes back
// to says which one it was, and what the restart did to the work running then.
export function useUpdateNote() {
  useEffect(() => {
    TakeUpdateNote().then(
      (note: UpdateNote | null) => {
        if (!note) return;
        const description = restartSummary(note.restart);
        toast.success(`lpm updated from ${note.from} to ${note.to}`, description ? { description } : undefined);
      },
      () => {},
    );
  }, []);
}
