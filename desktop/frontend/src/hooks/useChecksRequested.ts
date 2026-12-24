import { useEffect, useRef } from "react";
import { useChecksRequest } from "../store/checksRequest";

/** Opens the footer's checks menu when it's asked for from elsewhere. */
export function useChecksRequested(projectPath: string, active: boolean, open: () => void): void {
  const latest = useRef(open);
  latest.current = open;
  const asked = useChecksRequest((s) => s.request?.projectPath === projectPath);
  useEffect(() => {
    if (asked && active && useChecksRequest.getState().take(projectPath)) latest.current();
  }, [asked, active, projectPath]);
}
