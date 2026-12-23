import { useEffect, useState } from "react";
import { ShipOptions } from "../../bridge/commands";
import type { ShipAnswer } from "../shipOptions";

/** What `projectName`'s repository lets a shipped card do, asked as the ship
 *  window opens. */
export function useShipOptions(projectName: string, open: boolean, site: string): ShipAnswer {
  const [answer, setAnswer] = useState<ShipAnswer>({ kind: "loading" });
  useEffect(() => {
    if (!open) return;
    let live = true;
    setAnswer({ kind: "loading" });
    ShipOptions(projectName)
      .then((options) => {
        if (live) setAnswer({ kind: "loaded", options });
      })
      .catch(() => {
        if (live) setAnswer({ kind: "failed", reason: `lpm couldn't ask ${site} what this repository allows.` });
      });
    return () => {
      live = false;
    };
  }, [projectName, open, site]);
  return answer;
}
