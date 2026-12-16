import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { CLEANUP_FAILED, scriptFailure } from "../copyScripts";
import { toast } from "../notifications/toast";

/** Says when a deleted copy's cleanup script failed, whoever deleted the copy:
 *  what it was to remove may still be there. */
export function useCopyCleanupFailures(): void {
  useEffect(
    () =>
      EventsOn(CLEANUP_FAILED, (payload: { name?: string; message?: string } | null) => {
        if (!payload?.message) return;
        const { title, details } = scriptFailure(payload.message);
        toast.error(title, {
          id: `${CLEANUP_FAILED}:${payload.name ?? ""}`,
          description: "The copy was deleted, but what the script removes may still be there.",
          details,
        });
      }),
    [],
  );
}
