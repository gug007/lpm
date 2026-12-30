import { useCallback } from "react";
import { errorText } from "../errorText";
import { toast } from "../notifications/toast";
import { RunJobNow, SetJobEnabled } from "../../bridge/commands";

export { errorText };

/** Runs a job now, and says whether it started; a refusal (job off, waiting on
 * an answer) is told as a toast. */
export async function startJobRun(project: string, id: string): Promise<boolean> {
  try {
    await RunJobNow(project, id);
    return true;
  } catch (err) {
    toast.error(errorText(err));
    return false;
  }
}

export function runJobNow(project: string, id: string): void {
  void startJobRun(project, id);
}

// Automations row buttons, for one job in one project. They fire-and-forget; a
// rejection (invalid job, gone project) must still reach the user instead of
// dying in a void promise.
export function useJobCommands(refetch: () => Promise<void>) {
  const toggleEnabled = useCallback(
    (project: string, id: string, enabled: boolean) => {
      SetJobEnabled(project, id, enabled)
        .catch((err) => toast.error(errorText(err)))
        .finally(() => void refetch());
    },
    [refetch],
  );
  return { runNow: runJobNow, toggleEnabled };
}
