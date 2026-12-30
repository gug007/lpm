import { useEffect, useState } from "react";
import { aiAvailability, checkMachineAICLIs } from "../../../hooks/useAIPicker";
import type { JobComputer } from "./useJobComputer";

const NONE: string[] = [];

// The agents the computer an automation runs on doesn't have. Empty while that
// isn't known, as for a computer that can't be asked.
export function useMissingAgents(open: boolean, { slug, reachable }: JobComputer): string[] {
  const [found, setFound] = useState<{ slug: string | null; missing: string[] } | null>(null);

  useEffect(() => {
    if (!open || !reachable) return;
    let live = true;
    checkMachineAICLIs(slug).then(
      (a) => {
        if (!live || !a) return;
        const has = aiAvailability(a);
        setFound({ slug, missing: Object.keys(has).filter((cli) => has[cli] === false) });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [open, slug, reachable]);

  return reachable && found?.slug === slug ? found.missing : NONE;
}
