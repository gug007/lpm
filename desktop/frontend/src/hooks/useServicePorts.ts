import { useEffect, useState } from "react";
import { DetectServicePorts } from "../../bridge/commands";
import { portsLookedAt } from "../portLooks";
import { parseServicePorts, samePorts } from "../servicePorts";

const POLL_MS = 3000;

// Live TCP-listen ports per running service, polled while the project runs.
// A freshly-started service hasn't bound its port yet, so the map fills in over
// the first few polls. `running` flips the poller off (and clears) once stopped;
// `serviceKey` (the joined running-service names) re-arms it when the set changes.
// Nothing reads the map but this window's view, so a hidden window stops asking
// and asks again the moment it shows.
export function useServicePorts(
  projectName: string,
  running: boolean,
  serviceKey: string,
): Record<string, number[]> {
  const [ports, setPorts] = useState<Record<string, number[]>>({});

  useEffect(() => {
    if (!running) {
      setPorts({});
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;

    const poll = async () => {
      try {
        const next = parseServicePorts(await DetectServicePorts(projectName));
        if (cancelled) return;
        setPorts((prev) => (samePorts(prev, next) ? prev : next));
        portsLookedAt(projectName, next);
      } catch {
        // Detection is best-effort; a transient lsof or daemon failure just keeps
        // the last known ports until the next tick.
      }
    };
    const start = () => {
      if (timer !== undefined || document.hidden) return;
      void poll();
      timer = setInterval(poll, POLL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const onVisibility = () => (document.hidden ? stop() : start());

    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [projectName, running, serviceKey]);

  return ports;
}
