import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";

const PULL_FAILED = "copy-pull-failed";

/** Says when a copy was made without the newest commits though Pull latest was
 *  on, whoever made it. The copies of one batch share a toast, which counts them. */
export function useCopyPullFailures(): void {
  useEffect(
    () =>
      EventsOn(PULL_FAILED, (payload: { project?: string; message?: string } | null) => {
        if (!payload?.project || !payload.message) return;
        const original = displayNameForProjectName(payload.project, useAppStore.getState().projects);
        toast.warning(`Couldn't pull the latest changes into a copy of ${original}`, {
          description: payload.message,
        });
      }),
    [],
  );
}
