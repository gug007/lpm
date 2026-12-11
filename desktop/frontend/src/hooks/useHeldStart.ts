import { useCallback, useEffect } from "react";
import { missingBeforeStart } from "../startCheck";
import { useStartCheck } from "../store/startCheck";

const WORKING_MS = 1500;
const WAITING_MS = 5000;

/** The start of `project` that waits on things missing, looked at again while
 *  it's on screen so what gets sorted out leaves the list by itself. */
export function useHeldStart(project: string, visible: boolean) {
  const held = useStartCheck((s) => s.held[project]);
  const profile = held?.profile;
  const waiting = !!held && held.items.length > 0;
  const working = !!held && held.items.some((item) => item.started);

  const recheck = useCallback(async () => {
    if (profile === undefined) return;
    const items = await missingBeforeStart(project, profile);
    if (items) useStartCheck.getState().update(project, items);
  }, [project, profile]);

  useEffect(() => {
    if (!visible || !waiting) return;
    const look = () => {
      if (!document.hidden) void recheck();
    };
    const timer = setInterval(look, working ? WORKING_MS : WAITING_MS);
    window.addEventListener("focus", look);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", look);
    };
  }, [visible, waiting, working, recheck]);

  return { held, recheck };
}
