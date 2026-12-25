import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { useAppStore } from "../store/app";
import { leaveRemoved } from "../store/leaveDeleted";

/** Moves this window to the original of a copy deleted while it was open here: by
 *  the phone, the `lpm` command, another window or an automation. */
export function useProjectRemoved(): void {
  useEffect(
    () =>
      EventsOn("project-removed", (payload: { name?: string; original?: string } | null) => {
        if (!payload?.name) return;
        leaveRemoved(useAppStore.setState, useAppStore.getState, payload.name, payload.original);
      }),
    [],
  );
}
