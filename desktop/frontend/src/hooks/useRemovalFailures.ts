import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";

const REMOVAL_FAILED = "project-removal-failed";

/** Says why a project stayed when several were deleted at once, each on its own. */
export function useRemovalFailures(): void {
  useEffect(
    () =>
      EventsOn(REMOVAL_FAILED, (payload: { name?: string; message?: string } | null) => {
        if (!payload?.name || !payload.message) return;
        const project = displayNameForProjectName(payload.name, useAppStore.getState().projects);
        toast.error(`Couldn't delete ${project}`, {
          id: `${REMOVAL_FAILED}:${payload.name}`,
          description: payload.message,
        });
      }),
    [],
  );
}
