import { useEffect, useMemo, useState } from "react";
import { aiAvailability, checkAICLIs } from "../../hooks/useAIPicker";
import type { LaunchpadOption } from "../../launchpadAgentActions";
import { useAppStore } from "../../store/app";
import { pickStarts } from "./pickStarts";

const NONE: LaunchpadOption[] = [];

/** The agents a pick can start, while `wanted`. Those the computer turns out not
 *  to have go once that's known. */
export function usePickStarts(projectName: string, wanted: boolean): LaunchpadOption[] {
  const actions = useAppStore((s) => s.projects.find((p) => p.name === projectName)?.actions);
  const [installed, setInstalled] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    checkAICLIs(projectName)
      .then(aiAvailability)
      .then(
        (found) => live && setInstalled(found),
        () => {},
      );
    return () => {
      live = false;
    };
  }, [wanted, projectName]);
  return useMemo(
    () => (wanted ? pickStarts(projectName, installed) : NONE),
    [wanted, projectName, installed, actions],
  );
}
