import { useEffect, useState } from "react";
import { UsualCheckTimes } from "../../bridge/commands";
import { usualTimes } from "../checkTimes";

const NONE: ReadonlyMap<string, number> = new Map();

/** How long each check usually takes, by `checkKey`; asked for only while `wanted`. */
export function useUsualCheckTimes(projectPath: string, wanted: boolean): ReadonlyMap<string, number> {
  const [times, setTimes] = useState(NONE);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    UsualCheckTimes(projectPath)
      .then((read) => live && setTimes(usualTimes(read ?? [])))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [projectPath, wanted]);
  return times;
}
