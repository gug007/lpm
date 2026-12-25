import { useCallback, useEffect, useRef, useState } from "react";
import { serverDown, serviceUp } from "../../localServer";
import { onPortsLookedAt } from "../../portLooks";
import { useAppStore } from "../../store/app";

/** An address nothing answers at. */
export interface ServerWait {
  /** Where this computer reaches it: a tunnel, for a connected computer's. */
  target: string;
  /** What the address field says for it. */
  typed: string;
  /** The project's service it belongs to. */
  service: string | null;
  /** The page from before is still up, and was asked to reload. */
  stale: boolean;
}

/** Holds an address until its server answers, for as long as the service it
 *  belongs to runs. It asks when the project's own port check has just looked,
 *  so it adds no timer, and a service that's started meanwhile counts. */
export function useServerWait(projectName: string, onAnswer: (wait: ServerWait) => void) {
  const [wait, setWait] = useState<ServerWait | null>(null);
  const service = wait?.service ?? null;
  const up = useAppStore(
    (s) =>
      service !== null &&
      serviceUp(
        s.projects.find((p) => p.name === projectName),
        service,
      ),
  );
  const answer = useRef(onAnswer);
  answer.current = onAnswer;

  useEffect(() => {
    if (!wait || !up) return;
    let over = false;
    let asking = false;
    const stop = onPortsLookedAt(projectName, async () => {
      if (asking) return;
      asking = true;
      const down = await serverDown(projectName, wait.target);
      asking = false;
      if (over || down) return;
      over = true;
      setWait(null);
      answer.current(wait);
    });
    return () => {
      over = true;
      stop();
    };
  }, [wait, up, projectName]);

  const drop = useCallback(() => setWait(null), []);
  const dropStale = useCallback(() => setWait((now) => (now?.stale ? null : now)), []);
  const starting = useRef(false);
  const start = useCallback(async () => {
    const { projects, toggleService } = useAppStore.getState();
    const project = projects.find((p) => p.name === projectName);
    // Toggling one that runs, or is on its way, would stop it.
    if (service === null || starting.current || serviceUp(project, service)) return;
    starting.current = true;
    await toggleService(projectName, service);
    starting.current = false;
  }, [projectName, service]);

  return { wait, up, hold: setWait, drop, dropStale, start };
}
