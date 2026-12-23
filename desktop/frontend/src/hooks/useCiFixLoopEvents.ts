import { useEffect } from "react";
import { EventsOn } from "../../bridge/runtime";
import { toast } from "../notifications/toast";
import { settleStoppedLoop } from "../stoppedChecks";
import { useCiFixLoops } from "../store/ciFixLoop";
import { toastProject } from "../toastProject";
import { CI_FIX_LOOP_EVENT, type CiFixLoop } from "../types";

/** Keeps Keep fixing until green current, here and on connected computers,
 *  and says once how each loop ended: not checks that passed with nothing to
 *  fix, nor a pass a merge follows, which says so itself. */
export function useCiFixLoopEvents(): void {
  useEffect(() => {
    const off = EventsOn(CI_FIX_LOOP_EVENT, (loop: CiFixLoop) => {
      if (!loop?.project) return;
      useCiFixLoops.getState().apply(loop);
      const project = toastProject(loop.project);
      if (loop.state === "passed" && loop.round > 0 && !loop.merges) {
        toast.success(loop.detail, { description: `${loop.branch} · ${loop.agent}`, event: "ci", project });
      }
      if (loop.state === "stopped") {
        toast.error("Stopped fixing CI", { description: loop.detail, event: "ci", project });
        void settleStoppedLoop(loop);
      }
    });
    return () => {
      if (typeof off === "function") off();
    };
  }, []);
}
