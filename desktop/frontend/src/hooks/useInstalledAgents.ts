import { useEffect, useState } from "react";
import { aiAvailability, checkAICLIs } from "./useAIPicker";

const UNKNOWN: Record<string, boolean> = {};

/** Which agents the project's computer has. An agent without an answer, before
 *  the check is back or when it can't be made, isn't in it. */
export function useInstalledAgents(projectName: string): Record<string, boolean> {
  const [found, setFound] = useState({ projectName, installed: UNKNOWN });

  useEffect(() => {
    let current = true;
    checkAICLIs(projectName)
      .then((a) => current && setFound({ projectName, installed: aiAvailability(a) }))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [projectName]);

  return found.projectName === projectName ? found.installed : UNKNOWN;
}
