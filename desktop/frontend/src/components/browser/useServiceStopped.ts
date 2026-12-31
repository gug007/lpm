import { useEffect, useRef } from "react";
import { serverDown, serviceAt, serviceUp } from "../../localServer";
import { useAppStore } from "../../store/app";

// A restart is down for a moment, which is no news.
const DOWN_FOR_MS = 2500;

/** Calls `onStopped` when the project's service behind the page at `url` stops,
 *  and stays that way. A page no service serves is left alone. */
export function useServiceStopped(
  projectName: string,
  url: string | null,
  onStopped: (service: string) => void,
): void {
  const service = useAppStore((s) =>
    url === null ? null : serviceAt(s.projects.find((p) => p.name === projectName), url),
  );
  const up = useAppStore(
    (s) => service !== null && serviceUp(s.projects.find((p) => p.name === projectName), service),
  );
  const ran = useRef<string | null>(null);
  const stopped = useRef(onStopped);
  stopped.current = onStopped;

  useEffect(() => {
    if (up) ran.current = service;
    if (up || service === null || url === null || ran.current !== service) return;
    let over = false;
    const timer = setTimeout(async () => {
      const down = await serverDown(projectName, url);
      if (over || !down) return;
      ran.current = null;
      stopped.current(service);
    }, DOWN_FOR_MS);
    return () => {
      over = true;
      clearTimeout(timer);
    };
  }, [up, service, url, projectName]);
}
